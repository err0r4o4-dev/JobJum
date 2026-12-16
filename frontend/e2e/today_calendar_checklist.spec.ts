import { expect, test } from "@playwright/test";
import { login } from "./helpers";

function bangkokDateOffset(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

test("today page, checklist by job_type, interview, and calendar work end-to-end", async ({ page }) => {
  await login(page);
  const origin = new URL(page.url()).origin;
  const today = bangkokDateOffset(0);
  const yesterday = bangkokDateOffset(-1);
  const in3Days = bangkokDateOffset(3);

  // 1. สร้างใบสมัครฝึกงาน (สถานะ interested ใกล้ปิดรับใน 3 วัน)
  const internRes = await page.request.post("/api/applications", {
    headers: { Origin: origin },
    data: {
      companyName: "KBTG",
      position: "Software Intern",
      jobType: "internship",
      status: "interested",
      deadlineDate: in3Days,
    },
  });
  expect(internRes.status()).toBe(201);
  const intern = (await internRes.json()) as { id: string };

  // 2. สร้างใบสมัครที่เลยวันติดตามผลแล้ว ("ยังเงียบ")
  const silentRes = await page.request.post("/api/applications", {
    headers: { Origin: origin },
    data: {
      companyName: "SilentTech",
      position: "Backend Engineer",
      jobType: "full_time",
      status: "waiting",
      appliedDate: bangkokDateOffset(-15),
      followUpDate: yesterday,
    },
  });
  expect(silentRes.status()).toBe(201);

  // 3. เปิดหน้ารายละเอียดใบสมัครฝึกงาน ตรวจ Checklist ตาม job_type และเพิ่มนัดสัมภาษณ์
  await page.goto(`/app/applications/${intern.id}`);
  await page.getByRole("tab", { name: "Checklist" }).click();
  await expect(page.getByText("หนังสือจากมหาวิทยาลัย")).toBeVisible();

  // เพิ่มรายการเองใน Checklist แล้วติ๊ก
  await page.getByPlaceholder("เพิ่มรายการใหม่…").fill("เตรียม Transcript");
  await page.getByRole("button", { name: "เพิ่ม", exact: true }).click();
  const customCheckbox = page.getByRole("checkbox", { name: "เตรียม Transcript" });
  await expect(customCheckbox).toBeVisible();
  await customCheckbox.click();
  await expect(customCheckbox).toBeChecked();

  // เพิ่มนัดสัมภาษณ์วันนี้
  await page.getByRole("tab", { name: "รายละเอียด" }).click();
  await page.getByRole("button", { name: "เพิ่มนัดสัมภาษณ์" }).click();
  const ivDialog = page.getByRole("dialog", { name: "เพิ่มนัดสัมภาษณ์" });
  await ivDialog.getByLabel(/รอบที่/).fill("รอบที่ 1 — HR");
  await ivDialog.getByLabel(/วันที่สัมภาษณ์/).fill(today);
  await ivDialog.getByLabel(/เวลา/).fill("14:30");
  await ivDialog.getByLabel(/สถานที่หรือลิงก์/).fill("https://meet.google.com/jobjum-demo");
  await ivDialog.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(ivDialog).toBeHidden();
  await expect(page.getByText("รอบที่ 1 — HR", { exact: true })).toBeVisible();

  // 4. ตรวจหน้าวันนี้ (/app): ต้องเห็นสัมภาษณ์วันนี้ ใกล้ถึงกำหนด ยังเงียบ และสัดส่วนสถานะ
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "วันนี้ต้องทำอะไร" })).toBeVisible();
  await expect(page.getByText("สัมภาษณ์วันนี้")).toBeVisible();
  await expect(page.getByRole("heading", { name: /ใกล้ถึงกำหนด/ })).toBeVisible();
  await expect(page.getByText(/SilentTech/).first()).toBeVisible();
  await expect(page.getByRole("img", { name: "สัดส่วนสถานะ" })).toBeVisible();

  // 5. ตรวจหน้าปฏิทิน (/app/calendar): แสดงประเภทเหตุการณ์พร้อมข้อความกำกับ
  await page.goto("/app/calendar");
  await expect(page.getByRole("heading", { name: "ปฏิทิน" })).toBeVisible();
  await expect(page.getByText("วันสัมภาษณ์").first()).toBeVisible();
  await expect(page.getByText("วันปิดรับ").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "กำหนดการที่กำลังจะถึง" })).toBeVisible();

  // 6. ปิดสวิตช์แจ้งเตือนในหน้าตั้งค่า แล้วตรวจว่าหน้า /app ยังแสดงรายการตามปกติ (DESIGN.md › B8)
  await page.goto("/app/settings");
  const emailSwitch = page.getByRole("switch", { name: /ส่งอีเมลสรุปวันละครั้งเมื่อมีเรื่องใกล้ถึงกำหนด/ });
  await expect(emailSwitch).toBeChecked();
  await emailSwitch.click();
  await expect(emailSwitch).not.toBeChecked();

  await page.goto("/app");
  await expect(page.getByText("สัมภาษณ์วันนี้")).toBeVisible();
  await expect(page.getByText(/SilentTech/).first()).toBeVisible();
});
