import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("theme toggle switches theme, describes the next theme, and survives reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await login(page);
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);

  await page.getByRole("button", { name: "เปลี่ยนเป็นธีมมืด" }).click();
  await expect(html).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "เปลี่ยนเป็นธีมสว่าง" })).toBeVisible();

  await page.reload();
  await expect(html).toHaveClass(/dark/);
});

test("language switch changes UI text, html lang, and is saved to the profile", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByRole("heading", { name: "What to do today" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  const me = await (await page.request.get("/api/me")).json();
  expect(me.locale).toBe("en");
});
