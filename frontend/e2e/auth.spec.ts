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

test("email sign-up, wrong password rejection, and email login flow", async ({ page, context }) => {
  const email = `e2e-email-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = "SecurePassword123!";

  await page.goto("/login");
  await page.getByRole("button", { name: "สมัครสมาชิก" }).click();
  await expect(page.getByRole("heading", { name: "สมัครสมาชิก" })).toBeVisible();

  await page.getByLabel("ชื่อที่แสดง").fill("สมชาย ทดสอบ");
  await page.getByLabel("อีเมลของคุณ").fill(email);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(password);
  await page.getByLabel("ยืนยันรหัสผ่าน").fill(password);
  await page.getByRole("button", { name: "สมัครสมาชิก" }).click();

  await expect(page).toHaveURL(/\/app$/);
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name === "jj_session");
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "ข้าม" }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/app/settings");
  await expect(page.locator("#main").getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("อีเมลของคุณ").fill(email);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill("WrongPassword!");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("alert")).toHaveText("อีเมลหรือรหัสผ่านไม่ถูกต้อง");

  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test("switching to Forgot password view and submitting an email", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "เข้าสู่ระบบด้วย Google" })).toBeVisible();

  await page.getByRole("button", { name: "ลืมรหัสผ่าน?" }).click();
  await expect(page.getByRole("heading", { name: "ลืมรหัสผ่าน" })).toBeVisible();

  await page.getByLabel("อีเมลของคุณ").fill("nobody@example.com");
  await page.getByRole("button", { name: "ส่งลิงก์รีเซ็ตรหัสผ่าน" }).click();
  await expect(page.getByRole("status")).toBeVisible();
});
