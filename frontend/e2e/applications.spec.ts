import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("add job flow: direct form -> save -> detail -> change status", async ({ page }) => {
  await login(page);

  await page.goto("/app/applications");
  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  const dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await expect(dialog).toBeVisible();

  await expect(dialog.getByLabel(/บริษัท/)).toBeVisible();
  await dialog.getByLabel(/บริษัท/).fill("Agoda");
  await dialog.getByLabel(/ตำแหน่ง/).fill("Backend Engineer");
  await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
  await page.getByRole("link", { name: "ดูรายละเอียด" }).click();
  await expect(page).toHaveURL(/\/app\/applications\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Agoda" })).toBeVisible();
  await expect(page.getByText("รอผล")).toBeVisible();
  await expect(page.getByText(/อัปเดตล่าสุดโดยคุณ/)).toBeVisible();

  await page.getByRole("button", { name: "เปลี่ยนสถานะ" }).click();
  const statusDialog = page.getByRole("dialog", { name: "เปลี่ยนสถานะใบสมัคร" });
  await statusDialog.getByText("สัมภาษณ์").click();
  await statusDialog.getByRole("button", { name: "ยืนยัน" }).click();
  await expect(statusDialog).toBeHidden();
  await expect(page.getByText("สัมภาษณ์").first()).toBeVisible();

  await page.getByRole("tab", { name: "Timeline" }).click();
  await expect(page.getByText(/เปลี่ยนจาก รอผล เป็น สัมภาษณ์/)).toBeVisible();
});

test("passive inline duplicate warning warns on same company without blocking saving", async ({ page }) => {
  await login(page);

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

  await page.goto("/app/applications");
  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  const dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await dialog.getByLabel(/บริษัท/).fill("LINE MAN Wongnai");
  await expect(dialog.getByText("คุณเคยบันทึกบริษัทนี้ไว้ 1 รายการ")).toBeVisible();

  await dialog.getByLabel(/ตำแหน่ง/).fill("Product Manager");
  await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/app/applications");
  await expect(page.getByRole("link", { name: "Frontend Engineer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Product Manager" })).toBeVisible();
});

test("add job dialog remembers the last saved job type", async ({ page }) => {
  await login(page);

  await page.goto("/app/applications");
  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  let dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await dialog.getByLabel(/บริษัท/).fill("KBTG");
  await dialog.getByLabel(/ตำแหน่ง/).fill("Backend Intern");
  await dialog.getByText("ฝึกงาน/สหกิจ").click();
  await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "เพิ่มงาน" }).first().click();
  dialog = page.getByRole("dialog", { name: "เพิ่มงาน" });
  await expect(dialog.getByRole("radio", { name: "ฝึกงาน/สหกิจ" })).toBeChecked();
});
