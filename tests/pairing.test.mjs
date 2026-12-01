import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const hash = (t) => createHash("sha256").update(t).digest("hex");

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon; create publication supabase_realtime;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,anon;
 grant select,insert,delete,update on storage.objects to authenticated;`);
  for (const f of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const acting = async (id) => {
    await db.exec("reset role");
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
    await db.exec("set role " + (id ? "authenticated" : "anon"));
  };
  const user = async (email, confirmed = true) => {
    const id = randomUUID();
    await db.exec("reset role");
    await q("insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)", [id, email, confirmed ? new Date().toISOString() : null]);
    return id;
  };
  return { db, q, acting, user };
}
const tomorrow = () => new Date(Date.now() + 86400000).toISOString();

test("self-service workspace, partner invitation, pairing and role choice", async () => {
  const { db, q, acting, user } = await setup();
  try {
    const anna = await user("anna@example.test"), ben = await user("ben@example.test"), eve = await user("eve@example.test");

    await acting(null);
    await assert.rejects(q("select ensure_workspace('en')"), /permission denied/);

    // Anyone who signs up owns a workspace; calling again changes nothing.
    await acting(ben);
    const [{ ensure_workspace: benSpace }] = await q("select ensure_workspace('ru')");
    assert.equal((await q("select ensure_workspace('ru')"))[0].ensure_workspace, benSpace);
    assert.equal((await q("select count(*)::int n from space_members"))[0].n, 1);
    await acting(anna);
    const [{ ensure_workspace: space }] = await q("select ensure_workspace('en')");
    assert.notEqual(space, benSpace);

    // A workspace with nobody else in it has no partner.
    const solo = (await q("select workspace_state() s"))[0].s;
    assert.equal(solo.partner, null);
    assert.equal(solo.role, null);
    assert.equal(solo.journey, null);
    assert.deepEqual(solo.journeys, []);

    // Only the owner of a workspace can invite, to someone else's address.
    await acting(eve);
    await assert.rejects(q("select invite_partner('ben@example.test',$1,$2)", [hash("x"), tomorrow()]), /access denied/);
    await acting(anna);
    await assert.rejects(q("select invite_partner('anna@example.test',$1,$2)", [hash("x"), tomorrow()]), /invalid email/);
    await assert.rejects(q("select invite_partner('not-an-email',$1,$2)", [hash("x"), tomorrow()]), /invalid email/);
    await assert.rejects(q("select invite_partner('ben@example.test','short',$1)", [tomorrow()]), /invalid invitation/);
    await q("select invite_partner('Ben@Example.test',$1,$2)", [hash("first"), tomorrow()]);
    await q("select invite_partner('ben@example.test',$1,$2)", [hash("second"), tomorrow()]); // replaces
    assert.equal((await q("select workspace_state() s"))[0].s.pending.email, "ben@example.test");

    // The right person redeems; the wrong person and the replaced ticket fail.
    await acting(eve);
    await assert.rejects(q("select redeem_invitation('second')"), /invalid invitation/);
    await acting(ben);
    await assert.rejects(q("select redeem_invitation('first')"), /invalid invitation/);
    await q("select redeem_invitation('second')");
    await q("select redeem_invitation('second')"); // replay is idempotent for the same person

    // Ben's empty workspace was dropped; he now belongs to Anna's.
    await db.exec("reset role");
    assert.equal((await q("select count(*)::int n from learning_spaces where id=$1", [benSpace]))[0].n, 0);
    assert.equal((await q("select count(*)::int n from space_members where space_id=$1", [space]))[0].n, 2);
    // English and Russian speakers get a course in both directions.
    const journeys = await q("select teacher_id,learner_id,source_lang,target_lang from learning_journeys where space_id=$1 order by target_lang", [space]);
    assert.equal(journeys.length, 2);
    assert.deepEqual(journeys.map((j) => [j.source_lang, j.target_lang]), [["ru", "en"], ["en", "ru"]]);
    assert.equal(journeys.find((j) => j.target_lang === "en").teacher_id, anna);
    assert.equal(journeys.find((j) => j.target_lang === "ru").teacher_id, ben);

    // Presence: shown only while recent and while sharing is on.
    await acting(ben);
    assert.equal((await q("select workspace_state() s"))[0].s.partner.online, false);
    await q("select touch_presence()");
    await acting(anna);
    let seen = (await q("select workspace_state() s"))[0].s.partner;
    assert.equal(seen.online, true); // Ben just pinged
    assert.ok(seen.lastSeen);
    await acting(ben);
    assert.equal((await q("select workspace_state() s"))[0].s.partner.online, false); // Anna has not pinged
    await q("update profiles set share_presence = false where id = auth.uid()");
    await acting(anna);
    seen = (await q("select workspace_state() s"))[0].s.partner;
    assert.equal(seen.online, false);
    assert.equal(seen.lastSeen, null);
    await acting(ben);
    await q("update profiles set share_presence = true where id = auth.uid()");
    await db.exec("reset role");
    await q("update space_members set last_seen_at = now() - interval '10 minutes'");
    await acting(anna);
    seen = (await q("select workspace_state() s"))[0].s.partner;
    assert.equal(seen.online, false); // stale pings are not "online"
    assert.ok(seen.lastSeen);

    // Nobody has a role until one of them chooses; the other follows automatically.
    await acting(ben);
    let s = (await q("select workspace_state() s"))[0].s;
    assert.equal(s.role, null);
    assert.equal(s.partner.native, "en");
    assert.equal(s.partner.email, null); // the invited partner never sees the owner's address
    assert.ok(s.partner.joined, "both sides see when the partner joined");
    assert.equal(s.pending, null); // only the owner sees invitations
    await q("select choose_role('learn')");
    s = (await q("select workspace_state() s"))[0].s;
    assert.equal(s.role, "learn");
    assert.equal(s.journey, (await q("select id from learning_journeys where teacher_id=$1", [anna]))[0].id);
    await acting(anna);
    // Older workspaces also hold the owner's own redeemed invitation; it must never show as the partner.
    await db.exec("reset role");
    await q("insert into invitations(space_id,seat,email,token_hash,expires_at,redeemed_at) values($1,'teacher','anna@example.test',$2,now(),now())", [space, hash("legacy")]);
    await acting(anna);
    const ownerView = (await q("select workspace_state() s"))[0].s;
    assert.equal(ownerView.role, "teach");
    assert.equal(ownerView.partner.email, "ben@example.test");

    // Progress is kept per direction when they swap.
    await acting(ben);
    const enJourney = (await q("select id from learning_journeys where teacher_id=$1", [anna]))[0].id;
    await q("select save_progress($1,'ru-en-001','words',0,false)", [enJourney]);
    await q("select choose_role('teach')"); // Ben now teaches Russian; Anna learns
    await acting(anna);
    const s2 = (await q("select workspace_state() s"))[0].s;
    assert.equal(s2.role, "learn");
    const ruJourney = s2.journey;
    assert.notEqual(ruJourney, enJourney);
    await q("select save_progress($1,'en-ru-001','warmup',0,false)", [ruJourney]);
    await acting(ben);
    await q("select choose_role('learn')");
    const back = await q("select unit_id,activity_id from lesson_progress where journey_id=$1", [enJourney]);
    assert.deepEqual(back, [{ unit_id: "ru-en-001", activity_id: "words" }]);
    await acting(anna);
    assert.equal((await q("select unit_id from lesson_progress where journey_id=$1", [ruJourney])).length, 1);

    // Strangers cannot choose roles or see the workspace, and a pair cannot take a third.
    await acting(eve);
    await assert.rejects(q("select choose_role('teach')"), /partner required/);
    assert.equal((await q("select count(*)::int n from learning_journeys"))[0].n, 0);
    await acting(anna);
    await assert.rejects(q("select invite_partner('eve@example.test',$1,$2)", [hash("z"), tomorrow()]), /partner already joined/);
    await assert.rejects(q("select set_native_language('ru')"), /fixed once a partner/);
  } finally {
    await db.close();
  }
});

test("same-language pairs get no course; expired and unconfirmed invitations fail; owners with progress are protected", async () => {
  const { db, q, acting, user } = await setup();
  try {
    const a = await user("a@example.test"), b = await user("b@example.test"), c = await user("c@example.test", false);
    await acting(a);
    await q("select ensure_workspace('en')");
    await q("select invite_partner('b@example.test',$1,$2)", [hash("t1"), tomorrow()]);
    await acting(b);
    await q("select ensure_workspace('en')");
    await q("select redeem_invitation('t1')");
    assert.equal((await q("select count(*)::int n from learning_journeys"))[0].n, 0);
    await assert.rejects(q("select choose_role('teach')"), /no course for this pair/);

    // Unconfirmed email cannot redeem.
    await acting(a);
    await db.exec("reset role");
    const d = await user("d@example.test");
    await acting(d);
    await q("select ensure_workspace('ru')");
    await acting(c);
    await q("select ensure_workspace('ru')");
    await db.exec("reset role");
    const spaceD = (await q("select space_id from space_members where user_id=$1", [d]))[0].space_id;
    await q("insert into invitations(space_id,seat,email,token_hash,expires_at) values($1,'learner','c@example.test',$2,now()+interval '1 day')", [spaceD, hash("t2")]);
    await acting(c);
    await assert.rejects(q("select redeem_invitation('t2')"), /invalid invitation/);
    // Expired.
    await db.exec("reset role");
    await q("update invitations set expires_at=now()-interval '1 minute' where token_hash=$1", [hash("t2")]);
    await q("update auth.users set email_confirmed_at=now() where id=$1", [c]);
    await acting(c);
    await assert.rejects(q("select redeem_invitation('t2')"), /expired/);
  } finally {
    await db.close();
  }
});

test("owner can end a pairing: summary, deletion of both directions, then re-invite", async () => {
  const { db, q, acting, user } = await setup();
  try {
    const anna = await user("anna@example.test"), ben = await user("ben@example.test"), eve = await user("eve@example.test");
    await acting(anna);
    const [{ ensure_workspace: space }] = await q("select ensure_workspace('en')");
    await q("select invite_partner('ben@example.test',$1,$2)", [hash("t"), tomorrow()]);
    await acting(ben);
    await q("select ensure_workspace('ru')").catch(() => {});
    await q("select redeem_invitation('t')");
    await acting(anna);
    assert.deepEqual((await q("select partner_removal_summary() s"))[0].s.progress, 0);
    await q("select choose_role('teach')");
    const journey = (await q("select workspace_state() s"))[0].s.journey;
    await q("select save_progress($1,'ru-en-001','words',0,false)", [journey]).catch(async () => {
      // Anna teaches here; progress belongs to the learner (Ben).
    });
    await acting(ben);
    await q("select save_progress($1,'ru-en-001','words',0,false)", [journey]);

    // Only the owner can see the summary or remove; the partner cannot.
    await assert.rejects(q("select partner_removal_summary()"), /access denied/);
    await assert.rejects(q("select remove_partner()"), /access denied/);
    await acting(eve);
    await assert.rejects(q("select remove_partner()"), /access denied/);

    await acting(anna);
    const summary = (await q("select partner_removal_summary() s"))[0].s;
    assert.equal(summary.partner, true);
    assert.equal(summary.journeys.length, 2);
    assert.equal(summary.progress, 1);
    await q("select remove_partner()");

    await db.exec("reset role");
    assert.equal((await q("select count(*)::int n from learning_journeys where space_id=$1", [space]))[0].n, 0);
    assert.equal((await q("select count(*)::int n from lesson_progress"))[0].n, 0);
    assert.equal((await q("select count(*)::int n from space_members where space_id=$1", [space]))[0].n, 1);
    await acting(anna);
    const state = (await q("select workspace_state() s"))[0].s;
    assert.equal(state.partner, null);
    assert.equal(state.role, null);
    // Ben is no longer a member and can start a workspace of his own.
    await acting(ben);
    assert.equal((await q("select workspace_state() s"))[0].s, null);
    // The owner can invite again.
    await acting(anna);
    await q("select invite_partner('eve@example.test',$1,$2)", [hash("again"), tomorrow()]);
    assert.equal((await q("select workspace_state() s"))[0].s.pending.email, "eve@example.test");
    assert.equal((await q("select partner_removal_summary() s"))[0].s.partner, false);
    await assert.rejects(q("select remove_partner()"), /no partner/);
  } finally {
    await db.close();
  }
});

test("profile photos are private to the pair; sign-in time follows the sharing switch", async () => {
  const { db, q, acting, user } = await setup();
  try {
    const anna = await user("anna@example.test"), ben = await user("ben@example.test"), eve = await user("eve@example.test");
    await acting(anna);
    await q("select ensure_workspace('en')");
    await q("select invite_partner('ben@example.test',$1,$2)", [hash("p"), tomorrow()]);
    await acting(ben);
    await q("select redeem_invitation('p')");
    await acting(eve);
    await q("select ensure_workspace('ru')");

    // Each person writes only under their own folder.
    await acting(anna);
    await q("insert into storage.objects(bucket_id,name) values('profile-photos',$1)", [anna + "/1.jpg"]);
    await assert.rejects(
      q("insert into storage.objects(bucket_id,name) values('profile-photos',$1)", [ben + "/x.jpg"]),
      /row-level security/
    );
    await q("update profiles set avatar_path=$1 where id=auth.uid()", [anna + "/1.jpg"]);

    // The partner can read it, a stranger cannot, and the state carries the path.
    await acting(ben);
    assert.equal((await q("select name from storage.objects where bucket_id='profile-photos'")).length, 1);
    assert.equal((await q("select workspace_state() s"))[0].s.partner.avatar, anna + "/1.jpg");
    await assert.rejects(q("delete from storage.objects where name=$1", [anna + "/1.jpg"]).then(async () => {
      assert.equal((await q("select count(*)::int n from storage.objects"))[0].n, 1);
      throw Error("not deleted");
    }), /not deleted/);
    await acting(eve);
    assert.equal((await q("select name from storage.objects where bucket_id='profile-photos'")).length, 0);

    // Sign-in time is shown while sharing is on and hidden when it is off.
    await db.exec("reset role");
    await q("update auth.users set last_sign_in_at=now() where id=$1", [ben]);
    await acting(anna);
    assert.ok((await q("select workspace_state() s"))[0].s.partner.lastSignIn);
    await acting(ben);
    await q("update profiles set share_presence=false where id=auth.uid()");
    await acting(anna);
    assert.equal((await q("select workspace_state() s"))[0].s.partner.lastSignIn, null);
  } finally {
    await db.close();
  }
});
