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

test("guided week one: solo, invite, join, leave, resume", async ({
  browser,
}) => {
  const admin = createClient(env.API_URL, env.SECRET_KEY, options),
    space = randomUUID(),
    pw = "Local-" + randomUUID();
  const addresses = ["guide", "reader"].map(
    (prefix) => prefix + "-guided-" + space + "@example.test"
  );
  await invitePair(admin, site, space, ...addresses);
  const contexts = await Promise.all([
    browser.newContext({ baseURL: site }),
    browser.newContext({ baseURL: site, viewport: { width: 390, height: 844 } }),
  ]);
  try {
    const [guide, reader] = await Promise.all(contexts.map((c) => c.newPage()));
    guide.setDefaultTimeout(30000);
    reader.setDefaultTimeout(30000);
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
        .select("id")
        .eq("space_id", space)
        .single()
    ).data.id;
    const lesson = "/workspace/" + j + "/ru-en-001/guided";
    await reader.goto(lesson);
    await reader.getByRole("button", { name: "30 мин" }).click();
    await reader.getByRole("button", { name: "Начать урок" }).click();
    await expect(reader.getByText(/вымышленное имя|invented/i)).toBeVisible();
    await reader.getByRole("button", { name: "Пригласить преподавателя" }).click();
    await expect(
      reader.getByText(/Приглашение отправлено|Invitation pending/i)
    ).toBeVisible();
    await reader
      .getByRole("button", { name: /Готово · Дальше|I practised/i })
      .click();
    await guide.goto(lesson);
    await guide.getByRole("button", { name: /Присоединиться|Join lesson/i }).click();
    await expect(guide.getByText(/Ведёт|guiding/i)).toBeVisible();
    await reader.getByRole("button", { name: /Передать управление|Let teacher/i }).click();
    await expect(guide.getByText(/Ведёт преподаватель|Teacher is guiding/i)).toBeVisible();
    await guide.getByRole("button", { name: "Пропустить раунд" }).click();
    await guide.getByRole("button", { name: "Закончить совместное занятие" }).click();
    await expect(
      reader.getByText(/Партнёр вышел|partner left/i)
    ).toBeVisible({ timeout: 15000 });
    await reader.getByRole("link", { name: /Мой курс|My course/i }).click();
    await reader.getByRole("link", { name: /Начать урок|Begin lesson/i }).first().click();
    await expect(reader).toHaveURL(/ru-en-00[12]\/guided/);
    await guide.getByRole("button", { name: /Просмотреть ход урока|Rehearse/i }).click();
    await expect(guide.getByRole("button", { name: /Следующий раунд|Preview next/i })).toBeVisible();
    await guide.getByRole("button", { name: /Закрыть просмотр|Close rehearsal/i }).click();
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test("guided sample lessons across six months start", async ({ browser }) => {
  const admin = createClient(env.API_URL, env.SECRET_KEY, options),
    space = randomUUID(),
    pw = "Local-" + randomUUID();
  const addr = "reader-guided-m-" + space + "@example.test";
  await invitePair(admin, site, space, "guide-guided-m-" + space + "@example.test", addr);
  const context = await browser.newContext({ baseURL: site });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  try {
    await page.goto(await mail(addr));
    await page.locator("[name=password]").fill(pw);
    await page.getByRole("button", { name: /Set password/ }).click();
    await expect(page).toHaveURL(/workspace$/);
    const j = (
      await admin
        .from("learning_journeys")
        .select("id")
        .eq("space_id", space)
        .single()
    ).data.id;
    for (const unit of [
      "ru-en-001",
      "ru-en-013",
      "ru-en-025",
      "ru-en-037",
      "ru-en-049",
      "ru-en-061",
    ]) {
      await page.goto("/workspace/" + j + "/" + unit + "/guided");
      await page.getByRole("button", { name: /30 мин|30 min/i }).click();
      await page.getByRole("button", { name: /Начать урок|Begin lesson/i }).click();
      await expect(page.locator(".round-prompt").first()).toBeVisible();
      await expect(page.locator(".round-prompt").first()).not.toHaveText(
        /Greet someone at the door/
      );
    }
  } finally {
    await context.close();
  }
});