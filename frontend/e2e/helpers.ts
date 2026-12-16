import { expect, type Page } from "@playwright/test";

// login ผ่าน fake OIDC provider ด้วยอีเมลใหม่ทุกครั้ง เพื่อให้แต่ละ test มีข้อมูลของตัวเอง
export async function login(page: Page, opts: { onboard?: boolean } = {}) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto("/login");
  await page.getByRole("link", { name: /Google/ }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Name").fill("ผู้ทดสอบ E2E");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app$/);
  if (opts.onboard !== false) {
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "ข้าม" }).click();
    await expect(dialog).toBeHidden();
  }
  return email;
}
