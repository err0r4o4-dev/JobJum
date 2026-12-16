import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("visiting /app without logging in redirects to /login", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบ" })).toBeVisible();
});

test("visiting a nested /app route without logging in redirects to /login", async ({ page }) => {
  await page.goto("/app/settings");
  await expect(page).toHaveURL(/\/login$/);
});

test("login sets an HttpOnly session cookie and shows the first-visit question", async ({ page, context }) => {
  await login(page, { onboard: false });

  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name === "jj_session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");

  const dialog = page.getByRole("dialog", { name: "กำลังหางานประเภทไหน" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("ฝึกงาน/สหกิจ").click();
  await dialog.getByRole("button", { name: "ไปต่อ" }).click();
  await expect(dialog).toBeHidden();

  // คำตอบถูกบันทึก และคำถามไม่แสดงซ้ำ
  await page.reload();
  await expect(page.getByRole("heading", { name: "วันนี้ต้องทำอะไร" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/app/settings");
  await expect(page.getByRole("checkbox", { name: "ฝึกงาน/สหกิจ" })).toBeChecked();
});

test("logout invalidates the session", async ({ page, context }) => {
  await login(page);
  const before = (await context.cookies()).find((c) => c.name === "jj_session");
  expect(before).toBeDefined();

  await page.goto("/app/settings");
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL(/\/login$/);

  // ใส่ cookie เดิมกลับเข้าไป แล้ว session นั้นต้องใช้ไม่ได้แล้ว
  await context.addCookies([before!]);
  const res = await page.request.get("/api/me");
  expect(res.status()).toBe(401);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

test("login failure shows a retry option", async ({ page }) => {
  await page.goto("/login?error=1");
  await expect(page.getByRole("alert")).toHaveText("เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง");
  await expect(page.getByRole("link", { name: "ลองใหม่" })).toBeVisible();
});
