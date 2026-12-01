import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { invitePair } from "../../scripts/invite.mjs";
const env = JSON.parse(
  fs.readFileSync(
    process.env.LINGORA_TEST_RUNTIME || ".lingora-test-runtime.json"
  )
);
const site = "http://127.0.0.1:3219";
const options = { auth: { persistSession: false, autoRefreshToken: false } };
test.use({
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  },
});
async function mail(address) {
  let link;
  await expect
    .poll(async () => {
      const list = await fetch(
        env.MAILPIT_URL + "/api/v1/messages?limit=100"
      ).then((r) => r.json());
      const item = list.messages.find((x) =>
        x.To.some((t) => t.Address === address)
      );
      if (!item) return false;
      const body = await fetch(
        env.MAILPIT_URL + "/api/v1/message/" + item.ID
      ).then((r) => r.json());
      link = body.HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&");
      return true;
    })
    .toBe(true);
  return link;
}
test("assignment, voice consent and withdrawal, feedback, review, games and role boundaries", async ({
  browser,
}) => {
  const admin = createClient(env.API_URL, env.SECRET_KEY, options),
    space = randomUUID(),
    pw = "Local-" + randomUUID();
  const addresses = ["guide", "reader"].map(
    (prefix) => prefix + "-" + space + "@example.test"
  );
  await invitePair(admin, site, space, ...addresses);
  const contexts = await Promise.all([
    browser.newContext({ baseURL: site }),
    browser.newContext({
      baseURL: site,
      viewport: { width: 390, height: 844 },
      permissions: ["microphone"],
    }),
  ]);
  try {
    const [guide, reader] = await Promise.all(contexts.map((c) => c.newPage()));
    guide.setDefaultTimeout(10000);
    reader.setDefaultTimeout(10000);
    await Promise.all(
      [guide, reader].map(async (page, i) => {
        await page.goto(await mail(addresses[i]));
        await page.locator("[name=password]").fill(pw);
        await page.getByRole("button", { name: /Set password/ }).click();
        await expect(page).toHaveURL(/workspace$/);
      })
    );
    const j = (
      await admin
        .from("learning_journeys")
        .select("*")
        .eq("space_id", space)
        .single()
    ).data;
    const base = "/workspace/" + j.id + "/";
    const [g, l] = await Promise.all(
      addresses.map(async (email) => {
        const client = createClient(env.API_URL, env.PUBLISHABLE_KEY, options);
        expect(
          (await client.auth.signInWithPassword({ email, password: pw })).error
        ).toBeNull();
        return client;
      })
    );
    await guide.goto(base + "homework");
    await guide.getByLabel("Lesson", { exact: true }).selectOption("ru-en-024");
    await guide
      .getByLabel("Activity", { exact: true })
      .selectOption("dialogue");
    await guide
      .getByLabel("Instructions for the learner")
      .fill("Suggest a weekend meeting / Предложи встречу на выходных.");
    await guide.getByRole("button", { name: "Assign activity" }).click();
    await expect(guide.getByText("Awaiting learner response")).toBeVisible();
    const task = (
      await l.from("assignments").select("id").eq("journey_id", j.id).single()
    ).data.id;
    expect(
      (
        await l.from("assignments").insert({
          journey_id: j.id,
          lesson_id: "ru-en-001",
          activity_id: "words",
          prompt: "unassigned",
        })
      ).error
    ).toBeTruthy();
    await reader.goto(base + "homework");
    await reader.getByRole("link", { name: /Открыть упражнение/ }).click();
    await expect(
      reader.getByText("Репетиция диалога", { exact: true })
    ).toBeVisible();
    await reader
      .getByRole("button", { name: "Поменяться ролями и начать заново" })
      .click();
    const next = reader.getByRole("button", { name: "Следующая реплика / пропустить" });
    while (await next.count()) await next.click();
    await expect(
      reader.getByText("Новая ситуация", { exact: true })
    ).toBeVisible();
    await reader.goto(base + "ru-en-024?activity=words");
    await reader.getByRole("button", { name: "Начать игру" }).click();
    const board = reader.locator(".tile-grid button");
    await expect(board).toHaveCount(8);
    await board.nth(0).click();
    await board.nth(1).click();
    await expect(
      reader.getByText(/Пара найдена|Значения разные/)
    ).toBeVisible();
    await reader.getByRole("button", { name: "Начать заново" }).click();
    // Learn the shuffled board using only revealed tiles, then finish every pair.
    const positions = new Map();
    for (let i = 0; i < 8; i += 2) {
      await board.nth(i).click();
      positions.set((await board.nth(i).innerText()).trim(), i);
      await board.nth(i + 1).click();
      positions.set(
        (await board.nth(i + 1).innerText()).replace("✓", "").trim(),
        i + 1
      );
      const retry = reader.getByRole("button", { name: "Выбрать другую пару" });
      if (await retry.count()) await retry.click();
    }
    const source = JSON.parse(
      fs.readFileSync("data/ru-en.v1.json")
    ).lessons.find((l) => l.id === "ru-en-024");
    for (const [, en, ru] of source.words) {
      const first = board.nth(positions.get(en)),
        second = board.nth(positions.get(ru));
      if (await first.isEnabled()) {
        await first.click();
        await second.click();
      }
    }
    await expect(reader.getByText("Все пары найдены!")).toBeVisible();
    await reader
      .getByRole("link", { name: /Сохранить и повторить слова/ })
      .click();
    await reader
      .getByRole("button", { name: "Сохранить слово" })
      .first()
      .click();
    await expect(reader.locator(".flash")).toBeVisible();
    await reader.locator(".flash").click();
    await reader.getByRole("button", { name: /Помню · 3 дня/ }).click();
    await expect(reader.getByText("Всё повторено.")).toBeVisible();
    await reader.getByText(/Сохранённые слова/).click();
    await reader
      .getByLabel("Часовой пояс повторений")
      .selectOption("Europe/Moscow");
    await expect(reader.locator("time")).toContainText("Europe/Moscow");
    await reader.reload();
    await reader.getByText(/Сохранённые слова/).click();
    await expect(reader.getByLabel("Часовой пояс повторений")).toHaveValue(
      "Europe/Moscow"
    );
    expect(
      (await g.from("vocabulary_reviews").select("*").eq("journey_id", j.id))
        .data
    ).toEqual([]);
    const path = [j.id, j.learner_id, task, "a".repeat(64)].join("/");
    // Owner-only pending bytes exercise Storage policies independently of the browser preview.
    const privateBucket = l.storage.from("lesson-voice"),
      teacherBucket = g.storage.from("lesson-voice");
    const upload = await privateBucket.upload(
      path,
      new Uint8Array([26, 69, 223, 163, 0, 0, 0, 0, 0, 0, 0, 0]),
      { contentType: "audio/webm" }
    );
    expect(upload.error?.message).toBeUndefined();
    expect((await teacherBucket.download(path)).error).toBeTruthy();
    await reader.goto(base + "homework");
    await reader
      .getByRole("button", { name: "Удалить загруженный ранее черновик" })
      .click();
    await expect(
      reader.getByRole("button", { name: "Удалить загруженный ранее черновик" })
    ).toHaveCount(0);
    await reader.getByRole("button", { name: "Записать голос" }).click();
    await expect(reader.getByText("Идёт запись…")).toBeVisible();
    await reader.waitForTimeout(600);
    await reader.getByRole("button", { name: "Остановить запись" }).click();
    await expect(reader.locator("audio")).toHaveCount(1);
    await expect(
      reader.getByRole("button", { name: "Отправить ответ" })
    ).toBeDisabled();
    expect(
      (await g.from("submissions").select("*").eq("assignment_id", task)).data
    ).toEqual([]);
    await reader
      .getByRole("checkbox", {
        name: "Поделиться этой записью с преподавателем",
      })
      .check();
    await reader.getByRole("button", { name: "Отправить ответ" }).click();
    await expect(
      reader.getByText("Отправленный ответ", { exact: true })
    ).toBeVisible();
    await guide.reload();
    const submittedPath = (
      await l
        .from("submissions")
        .select("voice_path")
        .eq("assignment_id", task)
        .single()
    ).data.voice_path;
    const initialResponse = (
      await l
        .from("submissions")
        .select("response_id")
        .eq("assignment_id", task)
        .single()
    ).data.response_id;
    expect(
      (
        await l.rpc("review_submission", {
          task_id: task,
          response: initialResponse,
          comment_body: "learner cannot review",
        })
      ).error
    ).toBeTruthy();
    const play = await guide.request.get(base + "homework/" + task + "/audio");
    expect(play.status()).toBe(200);
    expect((await play.body()).length).toBeGreaterThan(100);
    await guide
      .getByLabel("Teacher feedback")
      .fill("Clear invitation. Try changing the time next.");
    await guide.getByRole("button", { name: "Save feedback" }).click();
    await expect(guide.getByRole("article").getByRole("status")).toHaveText(
      "Saved"
    );
    await reader.reload();
    await expect(reader.getByText(/Clear invitation/)).toBeVisible();
    expect(
      (
        await l
          .from("teacher_feedback")
          .insert({ assignment_id: task, body: "not allowed" })
      ).error
    ).toBeTruthy();
    const outsider = createClient(env.API_URL, env.PUBLISHABLE_KEY, options),
      outsiderMail = "outsider-" + space + "@example.test";
    expect(
      (
        await admin.auth.admin.createUser({
          email: outsiderMail,
          password: pw,
          email_confirm: true,
        })
      ).error
    ).toBeNull();
    await outsider.auth.signInWithPassword({
      email: outsiderMail,
      password: pw,
    });
    expect(
      (await outsider.from("assignments").select("*").eq("id", task)).data
    ).toEqual([]);
    expect(
      (await outsider.storage.from("lesson-voice").download(path)).error
    ).toBeTruthy();
    await reader.getByRole("button", { name: "Отозвать ответ" }).click();
    await reader
      .getByRole("button", { name: "Удалить ответ, запись и комментарий" })
      .click();
    await expect(
      reader.getByRole("button", { name: "Отправить ответ" })
    ).toBeVisible();
    expect((await teacherBucket.download(path)).error).toBeTruthy();
    expect((await privateBucket.download(submittedPath)).error).toBeTruthy();
    await reader
      .getByLabel("Письменный ответ")
      .fill("Let's meet at the park on Saturday.");
    await reader.getByRole("button", { name: "Отправить ответ" }).click();
    await expect(
      reader.getByText("Отправленный ответ", { exact: true })
    ).toBeVisible();
    await guide.reload();
    await expect(
      guide.getByText("Let's meet at the park on Saturday.", { exact: true })
    ).toBeVisible();
    expect(
      (
        await g.rpc("review_submission", {
          task_id: task,
          response: initialResponse,
          comment_body: "stale",
        })
      ).error
    ).toBeTruthy();
    const reversed = await admin
      .from("learning_journeys")
      .insert({
        space_id: space,
        learner_id: j.teacher_id,
        teacher_id: j.learner_id,
        source_lang: "en",
        target_lang: "ru",
      })
      .select("id")
      .single();
    expect(reversed.error).toBeNull();
    const reverseTask = {
      journey_id: reversed.data.id,
      lesson_id: "ru-en-001",
      activity_id: "words",
      prompt: "Synthetic role check",
    };
    expect(
      (await g.from("assignments").insert(reverseTask)).error
    ).toBeTruthy();
    expect((await l.from("assignments").insert(reverseTask)).error).toBeNull();
    expect(
      await reader.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
