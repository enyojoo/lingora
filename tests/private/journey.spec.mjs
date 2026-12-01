import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { invitePair } from "../../scripts/invite.mjs";

const env = JSON.parse(
  fs.readFileSync(
    process.env.LINGORA_TEST_RUNTIME || ".lingora-test-runtime.json",
    "utf8"
  )
);
const localSite = "http://127.0.0.1:3219";
const quiet = { auth: { persistSession: false, autoRefreshToken: false } };
async function mailLink(email, subject) {
  let link;
  await expect
    .poll(
      async () => {
        const list = await fetch(
          env.MAILPIT_URL + "/api/v1/messages?limit=100"
        ).then((r) => r.json());
        const item = list.messages.find(
          (m) =>
            m.To.some((x) => x.Address === email) && m.Subject.includes(subject)
        );
        if (!item) return false;
        const mail = await fetch(
          env.MAILPIT_URL + "/api/v1/message/" + item.ID
        ).then((r) => r.json());
        link = mail.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");
        return Boolean(link);
      },
      { timeout: 25000 }
    )
    .toBe(true);
  return link;
}
async function login(page, email, password) {
  await page.goto("/account");
  await page.locator("[name=email]").first().fill(email);
  await page.locator("[name=password]").fill(password);
  await page.getByRole("button", { name: "Войти / Sign in" }).click();
  await expect(page).toHaveURL(/workspace$/);
}
test("invites, sync, role isolation, private reflection, all course routes and recovery", async ({
  browser,
}) => {
  const id = randomUUID(),
    teacher = "teacher-" + id + "@example.test",
    learner = "learner-" + id + "@example.test",
    password = "Sample-" + randomUUID();
  const admin = createClient(env.API_URL, env.SECRET_KEY, quiet);
  const unauthorized = createClient(env.API_URL, env.PUBLISHABLE_KEY, quiet);
  const signup = await unauthorized.auth.signUp({
    email: "outsider-" + id + "@example.test",
    password,
  });
  expect(signup.error?.code).toBe("signup_disabled");
  await invitePair(admin, localSite, id, teacher, learner);
  const contexts = await Promise.all([
    browser.newContext({ baseURL: localSite }),
    browser.newContext({
      baseURL: localSite,
      viewport: { width: 375, height: 812 },
    }),
    browser.newContext({ baseURL: localSite }),
  ]);
  try {
    const [guide, a, b] = await Promise.all(contexts.map((c) => c.newPage()));
    async function accept(page, address) {
      const url = await mailLink(address, "Invitation");
      await page.goto(url);
      await page.locator("[name=password]").fill(password);
      await page.getByRole("button", { name: /Set password/ }).click();
      await expect(page).toHaveURL(/workspace$/);
    }
    await Promise.all([accept(guide, teacher), accept(a, learner)]);
    await guide.reload();
    const j = (
      await admin
        .from("learning_journeys")
        .select("id")
        .eq("space_id", id)
        .single()
    ).data.id;
    const path = "/workspace/" + j + "/ru-en-001";
    await a.goto(path);
    await a.getByRole("button", { name: /Дальше/ }).click();
    await expect(a.locator("h2")).toHaveText("Словарные карточки");
    await login(b, learner, password);
    await b.goto(path);
    await expect(b.locator("h2")).toHaveText("Словарные карточки");
    await b.getByRole("button", { name: /Дальше/ }).click();
    await a.getByRole("button", { name: "Назад" }).click();
    await expect(
      a.getByText("На другом устройстве сохранён другой шаг.")
    ).toBeVisible();
    await a.getByRole("button", { name: "Открыть сохранённый шаг" }).click();
    await expect(a.locator("h2")).toHaveText("Аудирование");
    // Keep a local choice when another device saves while this tab is open.
    await b.getByRole("button", { name: /Дальше/ }).click();
    await expect(b.locator("h2")).toHaveText("Собери фразу");
    await a.getByRole("button", { name: "Назад" }).click();
    await a.getByRole("button", { name: "Сохранить мой выбор" }).click();
    await expect(a.locator("h2")).toHaveText("Словарные карточки");
    // Drop precisely one progress request; the explicit retry must keep the chosen step.
    await a.route(
      "**/workspace/**",
      async (route) => {
        if (route.request().method() === "POST") {
          await route.abort();
          return;
        }
        await route.continue();
      },
      { times: 1 }
    );
    await a.getByRole("button", { name: /Дальше/ }).click();
    await a.getByRole("button", { name: "Повторить сохранение" }).click();
    await expect(a.locator("h2")).toHaveText("Аудирование");
    await a.getByText("Моя личная заметка", { exact: true }).click();
    await a
      .getByLabel("Личная заметка", { exact: true })
      .fill("synthetic note " + id);
    await a.getByRole("button", { name: "Сохранить заметку" }).click();
    await expect(a.locator("details [role=status]")).toHaveText("Сохранено");
    await guide.goto(path);
    await expect(guide.locator("h2")).toHaveText("Listening");
    await guide
      .getByText("Teaching guide and answers", { exact: true })
      .click();
    await expect(guide.getByText("My ___ is … — name")).toBeVisible();
    const direct = createClient(env.API_URL, env.PUBLISHABLE_KEY, quiet);
    await direct.auth.signInWithPassword({ email: teacher, password });
    expect(
      (await direct.from("private_notes").select("body").eq("journey_id", j))
        .data
    ).toEqual([]);
    expect(
      (
        await direct.rpc("save_progress", {
          journey: j,
          unit: "ru-en-001",
          activity: "words",
          expected_revision: 2,
          finish: false,
        })
      ).error
    ).toBeTruthy();
    const publicPage = await browser.newContext({ baseURL: localSite });
    try {
      const guest = await publicPage.newPage();
      await guest.goto(path);
      await expect(guest).toHaveURL(/account$/);
    } finally {
      await publicPage.close();
    }
    await b.reload();
    await b.getByText("Моя личная заметка", { exact: true }).click();
    await expect(b.getByLabel("Личная заметка", { exact: true })).toHaveValue(
      "synthetic note " + id
    );
    await b.getByRole("button", { name: "Удалить заметку" }).click();
    await expect(b.getByLabel("Личная заметка", { exact: true })).toHaveValue(
      ""
    );
    // Inspect every authenticated route and check the learner payload for guide leakage.
    const guideText = JSON.parse(
      fs.readFileSync("data/ru-en.v1.json", "utf8")
    ).lessons;
    const units = [
      ...Array.from(
        { length: 72 },
        (_, i) => "ru-en-" + String(i + 1).padStart(3, "0")
      ),
      ...Array.from({ length: 6 }, (_, i) => "review-0" + (i + 1)),
    ];
    for (const unit of units) {
      const response = await a.request.get("/workspace/" + j + "/" + unit);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain("Карта курса");
      expect(html).not.toContain("Teaching guide and answers");
      const source = guideText.find((l) => l.id === unit);
      if (source) expect(html).not.toContain(source.teacher.slice(0, 30));
    }
    for (const unit of ["ru-en-036", "ru-en-072", "review-06"]) {
      await a.goto("/workspace/" + j + "/" + unit);
      while (await a.getByRole("button", { name: /Дальше/ }).count()) {
        await a.getByRole("button", { name: /Дальше/ }).click();
        await expect(a.getByText("Сохраняем…", { exact: true })).toHaveCount(0);
      }
      await a.getByRole("button", { name: /^Завершить/ }).click();
      await expect(a.getByRole("heading", { name: "Завершено" })).toBeVisible();
    }
    const base = "/workspace/" + j;
    await a.getByRole("link", { name: /Посмотреть сертификат/ }).click();
    await expect(
      a.getByRole("heading", { name: "Сертификат о прохождении" })
    ).toBeVisible();
    expect(
      (await a.request.get(base + "/review-05/certificate")).status()
    ).toBe(404);
    expect((await guide.request.get(base + "/backup/download")).status()).toBe(
      404
    );
    const download = await a.request.get(base + "/backup/download");
    expect(download.headers()["cache-control"]).toContain("no-store");
    const backup = await download.json();
    expect(
      backup.progress.some(
        (row) => row.unit_id === "review-06" && row.completed_at
      )
    ).toBe(true);
    expect(backup.progress.every((row) => Object.keys(row).length === 3)).toBe(
      true
    );
    backup.progress.push({
      unit_id: "ru-en-071",
      activity_id: "words",
      completed_at: null,
    });
    const existing = backup.progress.find((row) => row.unit_id === "ru-en-036");
    existing.activity_id = "warmup";
    existing.completed_at = null;
    await a.goto(base + "/backup");
    const upload = async (file) =>
      a
        .locator("input[type=file]")
        .setInputFiles({
          name: "progress.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(file)),
        });
    await upload({ ...backup, owner: randomUUID() });
    await expect(a.getByRole("status")).toContainText("Выбери файл");
    await upload(backup);
    await expect(a.getByText("Записей для восстановления · 1")).toBeVisible();
    await a
      .getByRole("button", { name: "Восстановить недостающие записи" })
      .click();
    await expect(a.getByRole("status")).toContainText(
      "Восстановлено записей · 1"
    );
    const restored = await (
      await a.request.get(base + "/backup/download")
    ).json();
    expect(
      restored.progress.find((row) => row.unit_id === "ru-en-036").completed_at
    ).toBeTruthy();
    expect(
      restored.progress.find((row) => row.unit_id === "ru-en-071").activity_id
    ).toBe("words");
    expect(
      (await direct.rpc("restore_progress", { journey: j, checkpoints: [] }))
        .error
    ).toBeTruthy();
    await b.goto("/workspace");
    await b.getByRole("button", { name: /Sign out/ }).click();
    await b.getByText(/Forgot password/).click();
    await b.locator("details [name=email]").fill(learner);
    await b.getByRole("button", { name: /Send link/ }).click();
    await b.goto(await mailLink(learner, "Recovery"));
    const replacement = "Reset-" + randomUUID();
    await b.locator("[name=password]").fill(replacement);
    await b.getByRole("button", { name: /Set password/ }).click();
    await expect(b).toHaveURL(/workspace$/);
    await b.getByRole("button", { name: /Sign out/ }).click();
    await login(b, learner, replacement);
    await b.getByRole("button", { name: /Sign out/ }).click();
    await login(b, teacher, password);
    await b.goto(path);
    await expect(
      b.getByText("Teaching guide and answers", { exact: true })
    ).toBeVisible();
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
