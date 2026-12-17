import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("add job flow: duplicate check -> save -> detail -> change status", async ({ page }) => {
  await login(page);

  // เปิด popup เพิ่มงานจากหน้าใบสมัครงาน (เริ่มที่ขั้นเช็กซ้ำเสมอ)
  await page.goto("/app/applications");
  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  const dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await expect(dialog).toBeVisible();

  await dialog.getByPlaceholder("วางลิงก์ประกาศ หรือพิมพ์ชื่อบริษัท").fill("Agoda");
  await dialog.getByRole("button", { name: "เช็ก" }).click();
  await expect(dialog.getByText("ไม่พบในรายการที่คุณบันทึกไว้")).toBeVisible();

  await dialog.getByRole("button", { name: "บันทึกต่อ" }).click();
  await expect(dialog.getByLabel(/บริษัท/)).toHaveValue("Agoda");
  await dialog.getByLabel(/ตำแหน่ง/).fill("Backend Engineer");
  await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(dialog).toBeHidden();

  // toast แจ้งว่าบันทึกแล้วพร้อมลิงก์ไปหน้ารายละเอียด
  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
  await page.getByRole("link", { name: "ดูรายละเอียด" }).click();
  await expect(page).toHaveURL(/\/app\/applications\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Agoda" })).toBeVisible();
  await expect(page.getByText("รอผล")).toBeVisible();
  await expect(page.getByText(/อัปเดตล่าสุดโดยคุณ/)).toBeVisible();

  // เปลี่ยนสถานะเป็น สัมภาษณ์ แล้วตรวจ Timeline
  await page.getByRole("button", { name: "เปลี่ยนสถานะ" }).click();
  const statusDialog = page.getByRole("dialog", { name: "เปลี่ยนสถานะใบสมัคร" });
  await statusDialog.getByText("สัมภาษณ์").click();
  await statusDialog.getByRole("button", { name: "ยืนยัน" }).click();
  await expect(statusDialog).toBeHidden();
  await expect(page.getByText("สัมภาษณ์").first()).toBeVisible();

  await page.getByRole("tab", { name: "Timeline" }).click();
  await expect(page.getByText(/เปลี่ยนจาก รอผล เป็น สัมภาษณ์/)).toBeVisible();
});

test("duplicate check warns on same company but never blocks saving", async ({ page }) => {
  await login(page);

  // สร้างใบสมัครแรกผ่าน API ของ session ปัจจุบัน
  const res = await page.request.post("/api/applications", {
    headers: { Origin: new URL(page.url()).origin },
    data: {
      companyName: "LINE MAN Wongnai",
      position: "Frontend Engineer",
      jobType: "full_time",
      status: "waiting",
    },
  });
  expect(res.status()).toBe(201);

  // เปิด popup เพิ่มงานจากหน้าใบสมัครงาน แล้วเช็กบริษัทเดิม
  await page.goto("/app/applications");
  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  const dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await dialog.getByPlaceholder("วางลิงก์ประกาศ หรือพิมพ์ชื่อบริษัท").fill("LINE MAN Wongnai");
  await dialog.getByRole("button", { name: "เช็ก" }).click();
  await expect(dialog.getByText("คุณเคยบันทึกบริษัทนี้ไว้ 1 รายการ")).toBeVisible();

  // ยังบันทึกต่อได้
  await dialog.getByRole("button", { name: "บันทึกต่อ" }).click();
  await dialog.getByLabel(/ตำแหน่ง/).fill("Product Manager");
  await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/app/applications");
  await expect(page.getByRole("link", { name: "Frontend Engineer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Product Manager" })).toBeVisible();
});
