import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { backup } from "../lib/backup.ts";
test("backups accept only unique, valid course checkpoints and timestamps", () => {
  const file = {
    format: "lingora.progress.v1",
    owner: randomUUID(),
    journey: randomUUID(),
    progress: [
      {
        unit_id: "review-06",
        activity_id: "project",
        completed_at: "2026-12-01T00:00:00+00:00",
      },
    ],
  };
  assert.equal(backup.safeParse(file).success, true);
  for (const override of [
    { unit_id: "review-07" },
    { activity_id: "words" },
    { completed_at: "invalid" },
    { private_notes: "personal" },
  ]) {
    assert.equal(
      backup.safeParse({
        ...file,
        progress: [{ ...file.progress[0], ...override }],
      }).success,
      false
    );
  }
  assert.equal(
    backup.safeParse({
      ...file,
      progress: [...file.progress, ...file.progress],
    }).success,
    false
  );
});

test("restore rolls back an invalid batch, keeps existing checkpoints and enforces the learner role", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFileSync } = await import("node:fs");
  const db = new PGlite();
  const journey = randomUUID(),
    learner = randomUUID(),
    teacher = randomUUID(),
    space = randomUUID();
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;`);
    for (const name of [
      "202612010001_journeys",
      "202612010007_progress_restore",
    ])
      await db.exec(
        readFileSync("supabase/migrations/" + name + ".sql", "utf8")
      );
    await db.query("insert into auth.users(id) values($1),($2)", [
      learner,
      teacher,
    ]);
    await db.query("insert into learning_spaces(id) values($1)", [space]);
    await db.query(
      "insert into space_members(space_id,user_id,slot) values($1,$2,1),($1,$3,2)",
      [space, teacher, learner]
    );
    await db.query(
      "insert into learning_journeys(id,space_id,learner_id,teacher_id) values($1,$2,$3,$4)",
      [journey, space, learner, teacher]
    );
    await db.exec("set role authenticated");
    const act = (id) =>
      db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    const restore = (rows) =>
      db.query("select restore_progress($1,$2) as added", [
        journey,
        JSON.stringify(rows),
      ]);
    const row = {
      unit_id: "ru-en-001",
      activity_id: "words",
      completed_at: null,
    };
    await act(teacher);
    await assert.rejects(restore([row]), /access denied/);
    await act(learner);
    await assert.rejects(
      restore([row, { ...row, unit_id: "zzz" }]),
      /constraint/
    );
    assert.equal((await restore([row])).rows[0].added, 1);
    assert.equal(
      (await restore([{ ...row, activity_id: "reflection" }])).rows[0].added,
      0
    );
    assert.equal(
      (await db.query("select activity_id from lesson_progress")).rows[0]
        .activity_id,
      "words"
    );
  } finally {
    await db.close();
  }
});
