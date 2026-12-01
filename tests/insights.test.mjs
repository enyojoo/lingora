import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const hash = (t) => createHash("sha256").update(t).digest("hex");
const love = ["touch", "time", "words", "service", "gifts"];

test("love languages and personality: validated, private until shared, partner sees only what is shared", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon; create publication supabase_realtime;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,anon; grant select,insert,delete,update on storage.objects to authenticated;`);
    for (const f of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const acting = async (id) => {
      await db.exec("reset role");
      await q("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
      await db.exec("set role " + (id ? "authenticated" : "anon"));
    };
    const user = async (email) => {
      const id = randomUUID();
      await db.exec("reset role");
      await q("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, email]);
      return id;
    };
    const anna = await user("anna@example.test"), ben = await user("ben@example.test"), eve = await user("eve@example.test");
    await acting(anna);
    await q("select ensure_workspace('en')");
    await q("select invite_partner('ben@example.test',$1,$2)", [hash("t"), new Date(Date.now() + 86400000).toISOString()]);
    await acting(ben);
    await q("select redeem_invitation('t')");
    await acting(eve);
    await q("select ensure_workspace('ru')");

    await acting(null);
    await assert.rejects(q("select save_love_languages($1,null,'','quiz')", [love]), /permission denied/);

    // Validation: five distinct known languages only.
    await acting(ben);
    await assert.rejects(q("select save_love_languages($1,null,'','quiz')", [["words", "time", "gifts", "service"]]), /invalid love languages/);
    await assert.rejects(q("select save_love_languages($1,null,'','quiz')", [["words", "words", "gifts", "service", "touch"]]), /invalid love languages/);
    await assert.rejects(q("select save_love_languages($1,null,'','quiz')", [["words", "time", "gifts", "service", "money"]]), /invalid love languages/);
    await assert.rejects(q("select save_love_languages($1,null,$2,'ranked')", [love, "x".repeat(201)]), /invalid love languages/);
    await assert.rejects(q("select save_personality($1::jsonb)", [JSON.stringify({ o: 50, c: 50, e: 50, a: 50 })]), /invalid personality/);
    await assert.rejects(q("select save_personality($1::jsonb)", [JSON.stringify({ o: 50, c: 50, e: 150, a: 50, s: 50 })]), /invalid personality/);

    await q("select save_love_languages($1,$2,'A handwritten note','quiz')", [love, [...love].reverse()]);
    await q("select save_personality($1::jsonb)", [JSON.stringify({ o: 80, c: 40, e: 20, a: 70, s: 60 })]);

    // Private by default: the partner sees nothing, and cannot read the table.
    await acting(anna);
    let seen = (await q("select partner_insights() p"))[0].p;
    assert.equal(seen.love, null);
    assert.equal(seen.personality, null);
    assert.equal(seen.sharesLove, false);
    assert.equal((await q("select * from insights")).length, 0);

    // Sharing love languages only exposes those.
    await acting(ben);
    await q("select set_insight_sharing(true,false)");
    await acting(anna);
    seen = (await q("select partner_insights() p"))[0].p;
    assert.deepEqual(seen.love.receive, love);
    assert.equal(seen.love.note, "A handwritten note");
    assert.equal(seen.personality, null);
    await acting(ben);
    await q("select set_insight_sharing(true,true)");
    await acting(anna);
    assert.deepEqual((await q("select partner_insights() p"))[0].p.personality.scores, { o: 80, c: 40, e: 20, a: 70, s: 60 });

    // Switching sharing off hides it again; strangers and solo accounts get nothing.
    await acting(ben);
    await q("select set_insight_sharing(false,false)");
    await acting(anna);
    assert.equal((await q("select partner_insights() p"))[0].p.love, null);
    await acting(eve);
    assert.equal((await q("select partner_insights() p"))[0].p, null);

    // Feedback on suggestions is private and validated.
    await acting(anna);
    await q("select mark_care_idea('words01','done')");
    await q("select mark_care_idea('time02','skip')");
    await assert.rejects(q("select mark_care_idea('../x','done')"), /invalid idea/);
    await assert.rejects(q("select mark_care_idea('words01','maybe')"), /invalid idea/);
    assert.equal((await q("select count(*)::int n from care_feedback"))[0].n, 2);
    await q("select mark_care_idea('time02','clear')");
    assert.equal((await q("select count(*)::int n from care_feedback"))[0].n, 1);
    await acting(ben);
    assert.equal((await q("select count(*)::int n from care_feedback"))[0].n, 0);

    // Owners can erase their results.
    await q("select delete_my_insights()");
    assert.equal((await q("select count(*)::int n from insights"))[0].n, 0);
  } finally {
    await db.close();
  }
});
