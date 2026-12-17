import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("chat popup opens without overlapping Add Job, shows consent, source badge, and confirmation card", async ({ page }) => {
  await login(page);

  const addJobBtn = page.getByRole("button", { name: /เพิ่มงาน/ });
  const chatBtn = page.getByRole("button", { name: "แชทผู้ช่วย" });
  await expect(addJobBtn).toBeVisible();
  await expect(chatBtn).toBeVisible();

  const addBox = await addJobBtn.boundingBox();
  const chatBox = await chatBtn.boundingBox();
  expect(addBox).not.toBeNull();
  expect(chatBox).not.toBeNull();
  if (addBox && chatBox) {
    const overlapsHorizontally = addBox.x < chatBox.x + chatBox.width && chatBox.x < addBox.x + addBox.width;
    const overlapsVertically = addBox.y < chatBox.y + chatBox.height && chatBox.y < addBox.y + addBox.height;
    expect(overlapsHorizontally && overlapsVertically).toBe(false);
  }

  // สร้างใบสมัครจริง 1 รายการเพื่อทดสอบการ์ดยืนยันรอบ 3
  const createRes = await page.request.post("/api/applications", {
    headers: { Origin: new URL(page.url()).origin },
    data: { companyName: "ChatTest Co", position: "Backend", jobType: "full_time", status: "waiting" },
  });
  expect(createRes.status()).toBe(201);
  const created = (await createRes.json()) as { id: string };

  // mock เฉพาะ /api/chat และ /api/chat/usage ไม่เรียก AI จริง
  await page.route("**/api/chat/usage", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: true, usedToday: 0, dailyLimit: null, remaining: null }),
    });
  });
  await page.route("**/api/chat", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reply: "คุณยื่นไปแล้ว 1 ที่ คือ ChatTest Co และเตรียมเปลี่ยนสถานะเป็นสัมภาษณ์ให้แล้ว",
        source: "user_data",
        links: [
          {
            applicationId: created.id,
            companyName: "ChatTest Co",
            position: "Backend",
            status: "waiting",
            url: `/app/applications/${created.id}`,
          },
        ],
        proposedChanges: [
          {
            id: "prop-1",
            action: "change_status",
            applicationId: created.id,
            companyName: "ChatTest Co",
            position: "Backend",
            summary: "เปลี่ยนสถานะ ChatTest Co เป็น สัมภาษณ์",
            endpoint: `/applications/${created.id}/status`,
            method: "POST",
            payload: { status: "interview" },
          },
        ],
        usage: { configured: true, usedToday: 1, dailyLimit: null, remaining: null },
      }),
    });
  });

  await chatBtn.click();
  const dialog = page.getByRole("dialog", { name: "แชทผู้ช่วย" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/ผู้ให้บริการ AI/)).toBeVisible();
  await dialog.getByRole("button", { name: "รับทราบและเริ่มใช้งาน" }).click();

  await dialog.getByRole("button", { name: /ฉันยื่นไปกี่ที่แล้ว/ }).click();
  await expect(dialog.getByText("ข้อมูลของคุณ", { exact: true })).toBeVisible();
  await expect(dialog.getByText("รายการแก้ไขที่เสนอ (ยังไม่บันทึก)")).toBeVisible();

  // ก่อนกดยืนยัน สถานะใน DB ยังต้องเป็น waiting
  const before = (await (await page.request.get(`/api/applications/${created.id}`)).json()) as { status: string };
  expect(before.status).toBe("waiting");

  await dialog.getByRole("button", { name: "ยืนยันและบันทึก" }).click();
  await expect(dialog.getByText("บันทึกแล้ว")).toBeVisible();

  const after = (await (await page.request.get(`/api/applications/${created.id}`)).json()) as { status: string };
  expect(after.status).toBe("interview");
});
