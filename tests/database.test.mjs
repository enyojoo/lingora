import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL migration, invitation seats, RLS, revisions and notes", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 `);
    await db.exec(
      readFileSync("supabase/migrations/202612010001_journeys.sql", "utf8")
    );
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const teacher = randomUUID(),
      learner = randomUUID(),
      other = randomUUID(),
      space = randomUUID(),
      second = randomUUID();
    const acting = async (id) => {
      await db.exec("reset role");
      await q("select set_config('request.jwt.claim.sub',$1,false)", [
        id || "",
      ]);
      await db.exec("set role " + (id ? "authenticated" : "anon"));
    };
    for (const [id, email] of [
      [teacher, "guide@example.test"],
      [learner, "learner@example.test"],
      [other, "other@example.test"],
    ])
      await q("insert into auth.users values($1,$2,now())", [id, email]);
    await q("insert into learning_spaces values($1),($2)", [space, second]);
    for (const [seat, email, token, scope, expiry] of [
      ["teacher", "guide@example.test", "a", space, 1],
      ["learner", "learner@example.test", "b", space, 1],
      ["learner", "other@example.test", "c", second, -1],
    ]) {
      await q(
        "insert into invitations(space_id,seat,email,token_hash,expires_at) values($1,$2,$3,$4,now()+$5::int*interval '1 day')",
        [
          scope,
          seat,
          email,
          createHash("sha256").update(token).digest("hex"),
          expiry,
        ]
      );
    }
    await acting(null);
    await assert.rejects(
      q("select * from lesson_progress"),
      /permission denied/
    );
    await assert.rejects(
      q("select redeem_invitation('a')"),
      /permission denied/
    );
    await acting(other);
    await assert.rejects(
      q("select redeem_invitation('a')"),
      /invalid invitation/
    );
    await assert.rejects(q("select redeem_invitation('c')"), /expired/);
    await acting(teacher);
    await q("select redeem_invitation('a')");
    assert.equal((await q("select * from learning_journeys")).length, 0);
    await acting(learner);
    await q("select redeem_invitation('b')");
    await q("select redeem_invitation('b')");
    const [{ id: j }] = await q("select id from learning_journeys");
    const save = async (activity, revision, finish = false) =>
      (
        await q("select save_progress($1,'ru-en-001',$2,$3,$4) as result", [
          j,
          activity,
          revision,
          finish,
        ])
      )[0].result;
    assert.equal((await save("words", 0)).progress.revision, 1);
    assert.equal((await save("words", 0)).progress.revision, 1);
    assert.equal((await save("practice", 0)).saved, false);
    assert.ok((await save("reflection", 1, true)).progress.completed_at);
    assert.ok((await save("warmup", 2)).progress.completed_at);
    await q(
      "insert into private_notes(journey_id,unit_id,body) values($1,'ru-en-001','synthetic reflection')",
      [j]
    );
    await acting(teacher);
    assert.equal((await q("select * from lesson_progress")).length, 1);
    assert.equal((await q("select * from private_notes")).length, 0);
    await assert.rejects(save("practice", 3), /access denied/);
    assert.equal((await q("delete from private_notes returning *")).length, 0);
    await assert.rejects(
      q("insert into private_notes values($1,$2,'ru-en-001','x')", [
        j,
        learner,
      ]),
      /security policy/
    );
    await acting(other);
    assert.equal((await q("select * from learning_journeys")).length, 0);
    assert.equal((await q("select * from lesson_progress")).length, 0);
    await assert.rejects(save("words", 0), /access denied/);
    await db.exec("reset role");
    await q(
      "insert into learning_journeys(space_id,teacher_id,learner_id,source_lang,target_lang) values($1,$2,$3,'en','ru')",
      [space, learner, teacher]
    );
    await acting(teacher);
    const [{ id: reverse }] = await q(
      "select id from learning_journeys where learner_id=$1",
      [teacher]
    );
    await q("select save_progress($1,'review-01','mission',0,false)", [
      reverse,
    ]);
    await acting(learner);
    assert.equal(
      (await q("delete from private_notes returning body")).length,
      1
    );
  } finally {
    await db.close();
  }
});

test("all application tables enable row-level security from their first migration", async () => {
  const sql = readFileSync(
    "supabase/migrations/202612010001_journeys.sql",
    "utf8"
  );
  for (const [, table] of sql.matchAll(/create table public\.(\w+)/g))
    assert.ok(
      sql.includes(
        "alter table public." + table + " enable row level security;"
      )
    );
});

test("together lock, reveal, skip and memory sharing", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to authenticated,anon;
 grant select,insert,delete on storage.objects to authenticated;
 `);
    await db.exec(
      readFileSync("supabase/migrations/202612010001_journeys.sql", "utf8")
    );
    await db.exec(
      readFileSync("supabase/migrations/202612010006_together.sql", "utf8")
    );
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const teacher = randomUUID(),
      learner = randomUUID(),
      other = randomUUID(),
      space = randomUUID();
    const acting = async (id) => {
      await db.exec("reset role");
      await q("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
      await db.exec("set role " + (id ? "authenticated" : "anon"));
    };
    for (const [id, email] of [
      [teacher, "guide-together@example.test"],
      [learner, "learner-together@example.test"],
      [other, "other-together@example.test"],
    ])
      await q("insert into auth.users values($1,$2,now())", [id, email]);
    await db.exec("reset role");
    await q("insert into learning_spaces values($1)", [space]);
    for (const [seat, email, token] of [
      ["teacher", "guide-together@example.test", "ta"],
      ["learner", "learner-together@example.test", "tb"],
    ])
      await q(
        "insert into invitations(space_id,seat,email,token_hash,expires_at) values($1,$2,$3,$4,now()+interval '1 day')",
        [space, seat, email, createHash("sha256").update(token).digest("hex")]
      );
    await acting(teacher);
    await q("select redeem_invitation('ta')");
    await acting(learner);
    await q("select redeem_invitation('tb')");
    const [{ id: journey }] = await q("select id from learning_journeys");
    await acting(null);
    await assert.rejects(q("select * from together_sessions"), /permission denied/);
    await acting(other);
    await assert.rejects(
      q("select open_together($1,'discover',array['disc-001'])", [journey]),
      /access denied/
    );
    assert.equal((await q("select * from together_sessions")).length, 0);
    await acting(learner);
    const [{ open_together: session }] = await q(
      "select open_together($1,'discover',array['disc-001','disc-002'])",
      [journey]
    );
    await assert.rejects(
      q("select open_together($1,'discover',array['disc-001','disc-001'])", [
        journey,
      ]),
      /invalid deck/
    );
    const locked = async (id, answer, guess = "") =>
      (
        await q("select lock_together($1,1,$2,$3) as result", [
          session,
          answer,
          guess,
        ])
      )[0].result;
    const secret = "amber lighthouse secret";
    assert.equal((await locked(learner, secret)).ok, true);
    await assert.rejects(q("select * from together_locks"), /permission denied/);
    await acting(teacher);
    const waiting = (
      await q("select together_view($1) as result", [session])
    )[0].result;
    assert.equal(JSON.stringify(waiting).includes(secret), false);
    assert.equal(waiting.partnerLocked, true);
    assert.equal(
      (await q("select reveal_together($1,1) as result", [session]))[0].result
        .ok,
      false
    );
    const partner = "quiet harbor secret";
    assert.equal((await locked(teacher, partner)).ok, true);
    await acting(learner);
    assert.equal(
      JSON.stringify(
        (await q("select together_view($1) as result", [session]))[0].result
      ).includes(partner),
      false
    );
    const revealed = (
      await q("select reveal_together($1,1) as result", [session])
    )[0].result;
    assert.equal(revealed.ok, true);
    assert.equal(JSON.stringify(revealed.view.entries).includes(secret), true);
    assert.equal(JSON.stringify(revealed.view.entries).includes(partner), true);
    const moved = (
      await q("select move_together($1,$2,false) as result", [
        session,
        revealed.view.revision,
      ])
    )[0].result;
    assert.equal(moved.ok, true);
    assert.equal(moved.view.position, 1);
    assert.equal(JSON.stringify(moved).includes(secret), false);
    assert.equal(JSON.stringify(moved).includes(partner), false);
    await acting(teacher);
    assert.equal(
      (
        await q("select lock_together($1,$2,'second card','') as result", [
          session,
          moved.view.revision,
        ])
      )[0].result.ok,
      true
    );
    const stopped = (
      await q("select finish_together($1,$2) as result", [
        session,
        moved.view.revision,
      ])
    )[0].result;
    assert.equal(stopped.view.phase, "done");
    assert.equal(JSON.stringify(stopped).includes("second card"), false);
    await db.exec("reset role");
    assert.equal(
      (await q("select * from together_locks where session_id=$1", [session]))
        .length,
      0
    );
    await acting(learner);
    const [{ id: memory }] = await q(
      "insert into memories(journey_id,title,body) values($1,'Private lantern','Keep this hidden') returning id",
      [journey]
    );
    await acting(teacher);
    assert.equal((await q("select * from memories")).length, 0);
    assert.equal(
      (await q("update memories set shared=true where id=$1 returning id", [
        memory,
      ])).length,
      0
    );
    await acting(learner);
    await q("update memories set shared=true where id=$1", [memory]);
    await acting(teacher);
    assert.equal((await q("select title from memories"))[0].title, "Private lantern");
    await acting(other);
    assert.equal((await q("select * from memories")).length, 0);
    await acting(learner);
    const path =
      journey + "/" + learner + "/" + memory + "/" + "a".repeat(64);
    await q("update memories set media_path=$2, media_kind='image' where id=$1", [
      memory,
      path,
    ]);
    await assert.rejects(
      q("update memories set media_path='nope', media_kind='image' where id=$1", [
        memory,
      ]),
      /invalid media/
    );
    await q("delete from memories where id=$1", [memory]);
    await acting(teacher);
    assert.equal((await q("select * from memories")).length, 0);
    await acting(learner);
    await q(
      "insert into saved_prompts(journey_id,card_id) values($1,'disc-006')",
      [journey]
    );
    await acting(teacher);
    assert.equal((await q("select * from saved_prompts")).length, 0);
  } finally {
    await db.close();
  }
});

test("guided invite, join, handover, leave and completion", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create publication supabase_realtime;`);
    await db.exec(
      readFileSync("supabase/migrations/202612010001_journeys.sql", "utf8")
    );
    await db.exec(
      readFileSync("supabase/migrations/202612010008_guided_lessons.sql", "utf8")
    );
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const teacher = randomUUID(),
      learner = randomUUID(),
      space = randomUUID();
    const acting = async (id) => {
      await db.exec("reset role");
      await q("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
      await db.exec("set role " + (id ? "authenticated" : "anon"));
    };
    for (const [id, email] of [
      [teacher, "guide-guided@example.test"],
      [learner, "learner-guided@example.test"],
    ])
      await q("insert into auth.users values($1,$2,now())", [id, email]);
    await db.exec("reset role");
    await q("insert into learning_spaces values($1)", [space]);
    for (const [seat, email, token] of [
      ["teacher", "guide-guided@example.test", "ga"],
      ["learner", "learner-guided@example.test", "gb"],
    ])
      await q(
        "insert into invitations(space_id,seat,email,token_hash,expires_at) values($1,$2,$3,$4,now()+interval '1 day')",
        [space, seat, email, createHash("sha256").update(token).digest("hex")]
      );
    await acting(teacher);
    await q("select redeem_invitation('ga')");
    await acting(learner);
    await q("select redeem_invitation('gb')");
    const [{ id: journey }] = await q("select id from learning_journeys");
  const unit = "ru-en-001";
  const readState = async () =>
    (
      await q("select * from guided_lessons where journey_id=$1 and unit_id=$2", [
        journey,
        unit,
      ])
    )[0];
  const move = async (who, revision, command, destination) => {
    await acting(who);
    await q("select guided_move($1,$2,$3,$4,$5,30)", [
      journey,
      unit,
      revision,
      command,
      destination,
    ]);
    return readState();
  };
  await acting(learner);
  let state = await move(learner, 0, "begin", "warmup.recall");
  assert.equal(state.started, true);
  assert.equal(state.social, "alone");
  state = await move(learner, state.revision, "invite", state.round_id);
  assert.equal(state.social, "invite");
  state = await move(learner, state.revision, "done", "warmup.exchange");
  assert.equal(state.round_id, "warmup.exchange");
  state = await move(teacher, state.revision, "accept", state.round_id);
  assert.equal(state.social, "joined");
  assert.equal(state.teacher_leads, false);
  state = await move(learner, state.revision, "handover", state.round_id);
  assert.equal(state.teacher_leads, true);
  state = await move(teacher, state.revision, "done", "words.word0");
  assert.equal(state.round_id, "words.word0");
  state = await move(teacher, state.revision, "leave", state.round_id);
  state = await readState();
  assert.equal(state.social, "alone");
  assert.equal(state.teacher_leads, false);
  await acting(learner);
  await assert.rejects(
    q("select guided_move($1,$2,-1,'done',$3,30)", [
      journey,
      unit,
      state.round_id,
    ]),
    /stale round/
  );
  await acting(teacher);
  await assert.rejects(
    q("select guided_move($1,$2,$3,'begin',$4,30)", [
      journey,
      unit,
      state.revision,
      state.round_id,
    ]),
    /action unavailable/
  );
  } finally {
    await db.close();
  }
});
