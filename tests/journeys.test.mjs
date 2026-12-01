import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const migrations = [
  "202612010001_journeys.sql",
  "202612010010_teacher_first_journey.sql",
  "202612010011_multi_journey.sql",
  "202612010012_russian_units.sql",
];

test("reversed journey: members only, swapped roles, idempotent, isolated", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;`);
    for (const file of migrations)
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const [teacher, learner, stranger, solo] = Array.from({ length: 4 }, randomUUID);
    const [space, soloSpace] = [randomUUID(), randomUUID()];
    for (const [id, email] of [
      [teacher, "t@example.test"],
      [learner, "l@example.test"],
      [stranger, "s@example.test"],
      [solo, "o@example.test"],
    ])
      await q("insert into auth.users values($1,$2,now())", [id, email]);
    await q("insert into learning_spaces values($1),($2)", [space, soloSpace]);
    await q("insert into space_members values($1,$2,1),($1,$3,2),($4,$5,1)", [
      space, teacher, learner, soloSpace, solo,
    ]);
    await q(
      "insert into learning_journeys(space_id,teacher_id,learner_id) values($1,$2,$3),($4,$5,null)",
      [space, teacher, learner, soloSpace, solo]
    );
    const acting = async (id) => {
      await db.exec("reset role");
      await q("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
      await db.exec("set role " + (id ? "authenticated" : "anon"));
    };

    await acting(null);
    await assert.rejects(q("select start_reverse_journey($1)", [space]), /permission denied/);
    await acting(stranger);
    await assert.rejects(q("select start_reverse_journey($1)", [space]), /access denied/);
    await acting(solo);
    await assert.rejects(q("select start_reverse_journey($1)", [soloSpace]), /both partners/);

    await acting(learner);
    const [{ start_reverse_journey: first }] = await q("select start_reverse_journey($1)", [space]);
    await acting(teacher);
    const [{ start_reverse_journey: again }] = await q("select start_reverse_journey($1)", [space]);
    assert.equal(first, again);

    const rows = await q(
      "select id,teacher_id,learner_id,source_lang,target_lang from learning_journeys order by source_lang"
    );
    assert.equal(rows.length, 2);
    const reverse = rows.find((r) => r.id === first);
    assert.equal(reverse.teacher_id, learner);
    assert.equal(reverse.learner_id, teacher);
    assert.deepEqual([reverse.source_lang, reverse.target_lang], ["en", "ru"]);

    await acting(stranger);
    assert.equal((await q("select * from learning_journeys")).length, 0);
    await acting(learner);
    assert.equal((await q("select * from learning_journeys")).length, 2);
    // The reversed learner is the original teacher; Russian-course unit ids are accepted.
    await acting(teacher);
    const [{ save_progress: saved }] = await q(
      "select save_progress($1,'en-ru-001','warmup',0,false)",
      [first]
    );
    assert.equal(saved.saved, true);
    await assert.rejects(
      q("select save_progress($1,'en-ru-073','warmup',0,false)", [first]),
      /check constraint/
    );
    await assert.rejects(
      q("select save_progress($1,'xx-yy-001','warmup',0,false)", [first]),
      /check constraint/
    );
  } finally {
    await db.close();
  }
});
