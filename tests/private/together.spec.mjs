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
test("same-device cover, two-device reveal, and private memories", async ({
  browser,
}) => {
  const admin = createClient(env.API_URL, env.SECRET_KEY, options),
    space = randomUUID(),
    pw = "Local-" + randomUUID();
  const addresses = ["guide", "reader"].map(
    (prefix) => prefix + "-together-" + space + "@example.test"
  );
  await invitePair(admin, site, space, ...addresses);
  const contexts = await Promise.all([
    browser.newContext({ baseURL: site }),
    browser.newContext({ baseURL: site, viewport: { width: 390, height: 844 } }),
  ]);
  try {
    const [guide, reader] = await Promise.all(contexts.map((c) => c.newPage()));
    guide.setDefaultTimeout(20000);
    reader.setDefaultTimeout(20000);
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
    const base = "/workspace/" + j + "/";
    await reader.goto(base + "together/play?activity=discover");
    await reader.getByRole("button", { name: "Начать этот раунд" }).click();
    await reader.getByLabel("Ваш ответ").fill("Lanternfish");
    await reader.getByRole("button", { name: "Сохранить мой ответ" }).click();
    await expect(reader.getByRole("heading", { name: "Передайте устройство" })).toBeVisible();
    await expect(reader.getByText("Lanternfish")).toHaveCount(0);
    await reader.getByRole("button", { name: "Устройство у меня" }).click();
    await reader.getByLabel("Ваш ответ").fill("Bluecupboard");
    await reader.getByRole("button", { name: "Сохранить мой ответ" }).click();
    await expect(reader.getByText("Lanternfish")).toBeVisible();
    await expect(reader.getByText("Bluecupboard")).toBeVisible();
    await reader.getByRole("button", { name: "Следующая карточка" }).click();
    await expect(reader.getByText("Lanternfish")).toHaveCount(0);
    await reader.goto(base + "together");
    await reader.getByRole("button", { name: "Два устройства" }).first().click();
    await expect(reader).toHaveURL(/together\/[0-9a-f-]{36}$/);
    const session = new URL(reader.url()).pathname.split("/").pop();
    await guide.goto(base + "together/" + session);
    await reader.getByLabel("Ваш ответ").fill("amber lighthouse");
    await reader.getByRole("button", { name: "Сохранить мой ответ" }).click();
    await expect(guide.getByText("amber lighthouse")).toHaveCount(0);
    const teacher = createClient(env.API_URL, env.PUBLISHABLE_KEY, options);
    expect(
      (await teacher.auth.signInWithPassword({ email: addresses[0], password: pw }))
        .error
    ).toBeNull();
    const hidden = await teacher.rpc("together_view", { session });
    expect(JSON.stringify(hidden.data)).not.toContain("amber lighthouse");
    expect((await teacher.from("together_locks").select()).error).toBeTruthy();
    await expect(guide.getByText("Your partner has locked an answer.")).toBeVisible();
    await guide.getByLabel("Your answer").fill("quiet harbor");
    await guide.getByRole("button", { name: "Lock my answer" }).click();
    await expect(reader.getByRole("button", { name: "Открыть ответы" })).toBeEnabled();
    await reader.getByRole("button", { name: "Открыть ответы" }).click();
    await expect(reader.getByText("quiet harbor")).toBeVisible();
    await expect(guide.getByText("amber lighthouse")).toBeVisible();
    await reader.getByRole("button", { name: "Следующая карточка" }).click();
    await expect(reader.getByText("amber lighthouse")).toHaveCount(0);
    await expect(guide.getByText("amber lighthouse")).toHaveCount(0, {
      timeout: 10000,
    });
    await reader.goto(base + "memories");
    await reader.getByLabel("Название").fill("Private lantern");
    await reader.getByLabel("Заметка").fill("Keep this hidden");
    await reader.getByLabel("Фото, по желанию").setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64"
      ),
    });
    await reader.getByRole("button", { name: "Сохранить воспоминание" }).click();
    const media = reader.getByRole("link", { name: "Открыть фото" });
    await expect(media).toBeVisible();
    const href = await media.getAttribute("href");
    expect((await guide.request.get(href, { maxRedirects: 0 })).status()).toBe(404);
    await guide.goto(base + "memories");
    await expect(guide.getByText("Private lantern")).toHaveCount(0);
    await reader.getByRole("button", { name: "Поделиться с партнёром" }).click();
    await guide.reload();
    await expect(guide.getByText("Private lantern")).toBeVisible();
    expect((await guide.request.get(href, { maxRedirects: 0 })).status()).toBe(307);
    await reader.getByRole("button", { name: "Удалить" }).click();
    await reader.getByRole("button", { name: "Подтвердить удаление" }).click();
    await expect(reader.getByRole("heading", { name: "Private lantern" })).toHaveCount(0);
    await guide.reload();
    await expect(guide.getByText("Private lantern")).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
