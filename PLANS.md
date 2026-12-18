# PLANS: JobJum

ไฟล์นี้เป็นที่เดียวสำหรับติดตามงาน ไม่ต้องสร้าง `TODO.md` แยก กติกาอยู่ใน [AGENTS.md](AGENTS.md) การออกแบบอยู่ใน [DESIGN.md](DESIGN.md)

**สถานะงาน:** `[ ]` ยังไม่เริ่ม · `[/]` กำลังทำ · `[x]` เสร็จ · `[!]` ติดปัญหา

**ป้ายข้อมูล:** **[ตกลงแล้ว]** ยืนยันแล้ว · **[ข้อเสนอ]** ยังไม่ยืนยัน · **[ยังไม่ตัดสินใจ]** ยังไม่มีคำตอบ ([รายละเอียด](DESIGN.md#ป้ายสถานะข้อมูล))

ลำดับ phase เป็น **[ข้อเสนอ]**

## ภาพรวม

| Phase | ชื่อ | สถานะ |
| --- | --- | --- |
| — | เอกสารตั้งต้น | `[/]` |
| 2 | ตั้งโปรเจกต์ ฐานข้อมูล และ login | `[/]` ส่วนที่ทำบนเครื่องเสร็จแล้ว เหลือทดสอบ login กับ Google จริง |
| 3 | บันทึกใบสมัคร เช็กซ้ำ และสถานะ | `[/]` โค้ดและ verification อัตโนมัติผ่านแล้ว เหลือทดสอบกับผู้ใช้จริงอย่างน้อย 3 คน |
| 4 | หน้าวันนี้ ปฏิทิน และ Checklist | `[x]` |
| 5 | อีเมลแจ้งเตือน | `[/]` โค้ด workflow และ test อัตโนมัติเสร็จแล้ว เหลือตั้งค่าบัญชี/โดเมน Resend และ secrets ของ GitHub Actions ตอน deploy |
| 6 | ทดลองกับผู้ใช้จริง | `[ ]` |
| 7 | แชทผู้ช่วยรอบ 1–3 | `[/]` โค้ด, Go DB/eval/vision/external-URL tests, frontend unit tests และ Playwright E2E (`chat.spec.ts`) ผ่านแล้ว เหลือตั้งค่า `AI_API_KEY`/`AI_MODEL` (รุ่นที่รองรับ vision) เมื่อใช้งานจริง |

---

## เอกสารตั้งต้น

- [x] สร้าง `DESIGN.md`, `PLANS.md`, `AGENTS.md`, `CLAUDE.md`, `README.md`
- [ ] เจ้าของโปรเจกต์ตรวจเอกสาร
- [x] เจ้าของโปรเจกต์อนุมัติรายการ skill แล้วเพิ่มรายชื่อลงใน [AGENTS.md](AGENTS.md#skill-selection)
- [x] ติดตั้ง `frontend-design` ที่ `.claude/skills/frontend-design/`

---

## Phase 2: ตั้งโปรเจกต์ ฐานข้อมูล และ login

**Goal:** มีโครงโปรเจกต์ที่รันได้บนเครื่อง และเข้าสู่ระบบด้วย Google ได้

**Scope:** scaffold frontend และ backend, Docker Compose สำหรับ PostgreSQL บนเครื่อง, migration ของ `users` และ `sessions`, Google OIDC, route guard ของ `/app/*`

**Dependencies:** Open question ข้อ 5 (ยืนยัน stack) และการตรวจเรื่อง cookie ข้ามโดเมนใน [DESIGN.md › B1](DESIGN.md#b1-ภาพรวมระบบ-ข้อเสนอ)

### Tasks (Phase 2)

- [x] ตรวจเวอร์ชันล่าสุดของแต่ละเครื่องมือจากเอกสารทางการ แล้วบันทึกใน Decisions
- [x] ตัดสินวิธีวาง frontend กับ API ให้ session cookie ใช้งานได้ แล้วบันทึกใน Decisions (dev เท่านั้น ส่วน production อยู่ใน Phase 6)
- [x] scaffold frontend (React, Vite, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack Query, react-i18next, Fontsource)
- [x] scaffold backend (Go, Echo, pgx, sqlc, goose) และ OpenAPI spec เริ่มต้น (`api/openapi.yaml`)
- [x] Docker Compose สำหรับ PostgreSQL และเปิด extension `pg_trgm`
- [x] Migration `users`, `sessions` (และ `oauth_flows` สำหรับ state/nonce/PKCE)
- [x] Google OIDC: `state`, `nonce`, PKCE, ตรวจ ID token และสร้าง session
- [x] `/login`, logout, route guard
- [x] คำถามประเภทงานในการเข้าใช้ครั้งแรก
- [x] ตั้ง `react-i18next` สำหรับไทย/อังกฤษ และ `users.locale`
- [x] ติดตั้งฟอนต์ `Inter Variable` และ `Noto Sans Thai Variable` จาก Fontsource แล้วตั้ง font stack ตาม [DESIGN.md › A12](DESIGN.md#a12-แนวทางหน้าตา)
- [x] ตั้ง color tokens และ theme light/dark ตาม [DESIGN.md › A12](DESIGN.md#a12-แนวทางหน้าตา) แล้วตรวจ contrast ทุกคู่สีระดับ AA
- [x] เขียนคำสั่ง build/test จริงลงใน [AGENTS.md](AGENTS.md#quality-gates)

### Acceptance criteria (Phase 2)

- [!] เข้าสู่ระบบด้วย Google บนเครื่องได้ และ cookie เป็น `HttpOnly`: ผ่านกับ fake OIDC provider บนเครื่อง (Go test + Playwright) ส่วน Google จริงยังไม่ได้ทดสอบเพราะยังไม่มี client ID/secret
- [x] เข้า `/app` โดยไม่ล็อกอินแล้วถูกพาไป `/login`
- [x] logout แล้ว session ใช้ไม่ได้อีก
- [x] ไม่มี secret อยู่ใน repository (มีเฉพาะค่าปลอมของ fake provider และ test)
- [x] ทุกคู่สีใน color tokens ผ่าน contrast ระดับ AA ทั้ง light และ dark (`frontend/src/shared/theme/contrast.test.ts`)

**Tests:** Go test ของการตรวจ `state`, `nonce`, token ที่หมดอายุ, session ที่ถูกลบ และ Playwright test ของ route guard

---

## Phase 3: บันทึกใบสมัคร เช็กซ้ำ และสถานะ

**Goal:** ผู้ใช้เพิ่มงาน เช็กซ้ำ และอัปเดตสถานะได้

**Scope:** `companies`, `company_aliases`, `applications`, `application_events`, popup เพิ่มงาน, `/app/applications`, `/app/applications/:id` (ส่วนหัว วันสำคัญ Timeline โน้ต)

**Dependencies:** Phase 2 และผู้ทดสอบอย่างน้อย 3 คน (นักศึกษาหรือคนทำงานที่ติดต่อได้)

### Tasks (Phase 3)

- [x] Migration ของตารางใน Scope
- [x] normalize URL และตัด tracking parameter (กำหนดรายการ parameter)
- [x] แยกโดเมนหลักให้รองรับ suffix อย่าง `.co.th` และกำหนดรายการโดเมนกลาง
- [x] ตัดคำนำหน้าและคำท้ายชื่อบริษัท แล้วค้นด้วย `pg_trgm`
- [x] ปรับค่า similarity threshold จากข้อมูลทดสอบ แล้วบันทึกใน Decisions
- [x] `POST /api/duplicate-check` คืนผลครบ 4 แบบตาม [B5](DESIGN.md#b5-กติกาเช็กก่อนยื่น-ข้อเสนอ)
- [x] CRUD ใบสมัคร และ `POST /api/applications/{id}/status`
- [x] Popup เพิ่มงาน 3 ขั้น
- [x] หน้ารายการ (ค้นหา กรอง เรียง) และหน้ารายละเอียด
- [x] ใส่สถานะ empty, loading, error ตาม [DESIGN.md › A8](DESIGN.md#a8-สถานะ-empty-loading-error) และข้อความ UI ตาม [A11](DESIGN.md#a11-ข้อความบน-ui)
- [ ] ให้ผู้ใช้อย่างน้อย 3 คนลองเพิ่มงานบนเครื่องที่รันอยู่ แล้วจับเวลา **[ข้อเสนอ]**
- [ ] ถามผู้ทดสอบว่าเคยยื่นบริษัทเดียวกันผ่านคนละช่องทางไหม (เช่น เว็บหางานกับเว็บบริษัท) เพราะหน้าประวัติของเว็บหางานแต่ละเว็บเห็นเฉพาะการสมัครในเว็บตัวเอง
- [ ] ถามผู้ทดสอบว่าทำไมการดูจากอีเมลหรือเว็บหางานถึงไม่พอ และยอมใช้เวลาบันทึกเองแค่ไหน
- [ ] ปรับ DESIGN.md ตามผลทดสอบ

### Acceptance criteria (Phase 3)

- [x] ผลเช็กครบ 4 แบบ และใช้ข้อความ "ไม่พบในรายการที่คุณบันทึกไว้" เมื่อไม่พบ
- [x] บันทึกได้เสมอแม้ผลเช็กจะพบรายการซ้ำ
- [x] server ไม่เปิด URL ที่ผู้ใช้ส่งมา
- [x] ทุกการเปลี่ยนสถานะมี `application_events` และหน้าจอแสดง "อัปเดตล่าสุดโดยคุณ [วันที่]"
- [x] `interested` ไม่ถูกนับว่ายื่นแล้ว
- [x] ผู้ใช้คนหนึ่งเข้าถึงใบสมัครของผู้ใช้อื่นไม่ได้
- [x] ทุกสถานะในหน้ามีข้อความกำกับ ไม่ใช้สีอย่างเดียว
- [ ] บันทึกเวลาที่ใช้เพิ่มงานจริงของผู้ใช้ทุกคนที่ทดสอบ เทียบกับเป้าหมาย 10 วินาที **[ข้อเสนอ]**

**Tests:** Go test ของ normalize URL, โดเมนกลาง, ตัดชื่อบริษัท, ผลเช็กทั้ง 4 แบบ, การแยกข้อมูลระหว่างผู้ใช้ และ Playwright test ของ flow เพิ่มงานตั้งแต่เช็กซ้ำจนบันทึก รวมถึงทดสอบการใช้งานกับผู้ใช้อย่างน้อย 3 คน

---

## Phase 4: หน้าวันนี้ ปฏิทิน และ Checklist

**Goal:** ผู้ใช้เปิด `/app` แล้วรู้ว่าวันนี้ต้องทำอะไร

**Scope:** `interviews`, `checklist_items`, `/app`, `/app/calendar`, Checklist ในหน้ารายละเอียด

**Dependencies:** Phase 3 และ Open question ข้อ 4 (ลำดับของหนังสือจากมหาวิทยาลัย)

### Tasks (Phase 4)

- [x] Migration `interviews`, `checklist_items`
- [x] สร้าง Checklist ตาม `job_type` เมื่อสร้างใบสมัคร ([A7](DESIGN.md#a7-checklist-ตามประเภทงาน-ข้อเสนอ))
- [x] `GET /api/today` และหน้า `/app` ครบ 5 ส่วน
- [x] คำนวณ "ยังเงียบ" จาก `waiting` ที่เลย `follow_up_date`
- [x] `GET /api/calendar` และหน้าปฏิทิน
- [x] CRUD นัดสัมภาษณ์

### Acceptance criteria (Phase 4)

- [x] "วันนี้" คำนวณตามเขต `Asia/Bangkok` ทั้งในหน้าวันนี้และปฏิทิน
- [x] ปฏิทินแสดงวันปิดรับ วันติดตามผล และวันสัมภาษณ์ พร้อมข้อความกำกับประเภท
- [x] Checklist ตรงกับ `job_type` ของใบสมัคร

**Tests:** Go test ของการคำนวณวันในช่วงรอยต่อของวันตามเวลา UTC กับ `Asia/Bangkok`, เงื่อนไข "ยังเงียบ" และ Playwright test ของหน้า `/app` และปฏิทิน

---

## Phase 5: อีเมลแจ้งเตือน

**Goal:** ส่งอีเมลสรุปวันละครั้งโดยไม่ส่งซ้ำและไม่ส่งเรื่องที่ไม่ตรงเงื่อนไขแล้ว

**Scope:** `notifications`, job สร้างรายการแจ้งเตือน, ส่งอีเมลผ่าน Resend, GitHub Actions, ลิงก์ปิดการแจ้งเตือน, สวิตช์ใน `/app/settings`

**Dependencies:** Phase 4 และบัญชี Resend กับโดเมนผู้ส่ง (ต้องให้เจ้าของโปรเจกต์ตั้งค่า)

### Tasks (Phase 5)

- [x] Migration `notifications` พร้อม unique key (`application_id`, `kind`, `due_date`)
- [x] `POST /api/internal/jobs/daily-digest` ที่ตรวจ secret
- [x] เช็กสถานะล่าสุดก่อนส่ง และเปลี่ยนรายการที่ไม่ตรงเงื่อนไขเป็น `skipped`
- [x] template อีเมลที่หัวข้อเป็นกลาง
- [x] ลิงก์ปิดการแจ้งเตือน (`GET` แสดงหน้ายืนยัน, `POST` ปิดจริง)
- [x] GitHub Actions workflow วันละครั้ง ตั้งเวลา 09:00 `Asia/Bangkok`
- [x] ตรวจเอกสาร Resend เรื่อง idempotency key และ header สำหรับยกเลิกการรับอีเมล

### Acceptance criteria (Phase 5)

- [x] เรียก job ซ้ำในวันเดียวกันแล้วไม่ส่งอีเมลซ้ำ
- [x] ใบสมัครที่เปลี่ยนสถานะแล้วไม่ถูกเตือนผิดเรื่อง
- [x] หัวข้ออีเมลไม่มีชื่อบริษัทหรือคำว่าสมัครงาน
- [x] เปิดลิงก์ในอีเมลแล้วสถานะไม่เปลี่ยน
- [x] ปิดแจ้งเตือนแล้ว หน้า `/app` ยังแสดงรายการตามปกติ และเปิดใหม่แล้วไม่ส่งเรื่องเก่าย้อนหลัง

**Tests:** Go test ของการเลือกรายการตาม `kind`, การรัน job ซ้ำ, การเช็กสถานะก่อนส่ง, การเปิดแจ้งเตือนใหม่ และการตรวจ secret โดยใช้ email sender ปลอม ห้ามส่งอีเมลจริงใน test

---

## Phase 6: ทดลองกับผู้ใช้จริง

**Goal:** ดูว่าผู้ใช้ยังกลับมาอัปเดตใบสมัครหลัง 2 สัปดาห์หรือไม่

**Scope:** deploy บน Render และ Neon แล้วชวนผู้ใช้ทั้งนักศึกษาและคนทำงานที่ติดต่อได้มาใช้

**Dependencies:** Phase 5 และ Open question ข้อ 2 (เป้าหมายและกำหนดส่ง)

### Tasks (Phase 6)

- [ ] ตรวจราคาและโควตาของ Render, Neon, Resend จากเอกสารทางการ แล้วบันทึกใน Decisions
- [ ] deploy (ต้องได้รับอนุญาตจากเจ้าของโปรเจกต์ก่อน)
- [ ] กำหนดตัวชี้วัด เช่น จำนวนผู้ใช้ที่ยังอัปเดตสถานะหลัง 2 สัปดาห์
- [ ] เก็บความเห็นจากผู้ใช้
- [ ] สรุปผลและบันทึก Decision ว่าจะทำ Phase 7 ต่อหรือปรับระบบหลักก่อน

### Acceptance criteria (Phase 6)

- [ ] มีข้อมูลการใช้งานจริงครบ 2 สัปดาห์
- [ ] มีสรุปผลที่อ้างอิงข้อมูลจริง ส่วนเกณฑ์ตัวเลขที่ถือว่าผ่าน **[ยังไม่ตัดสินใจ]**

**Tests:** รัน Playwright test ทั้งชุดกับ environment ที่ deploy ก่อนเชิญผู้ใช้

---

## Phase 7: แชทผู้ช่วยรอบ 1–3

**Goal:** ผู้ใช้ถามเรื่องใบสมัครของตัวเองได้ และได้คำตอบที่อ้างอิงข้อมูลจริงในฐานข้อมูล

**Scope:** รอบ 1–3 ตาม [DESIGN.md › B9](DESIGN.md#b9-chat-flow-หลัง-mvp) แชทผู้ช่วยเป็นฟีเจอร์ที่ต้องมี **[ตกลงแล้ว]** ส่วนการให้ทำหลังระบบหลักเสร็จเป็น **[ข้อเสนอ]**

**Dependencies:** Phase 6 และ Open question ข้อ 6 (ผู้ให้บริการ AI และงบ)

### Tasks (Phase 7)

- [x] เลือกผู้ให้บริการ AI ที่รองรับ tool calling แล้วบันทึกใน Decisions (OpenAI-compatible ผ่าน `net/http`)
- [x] ตั้งจำนวนคำถามต่อวันและข้อความแจ้งเรื่องการส่งข้อมูลให้ผู้ให้บริการ AI (ค่าเริ่มต้นไม่จำกัด มีกลไกเพดานผ่าน `CHAT_DAILY_LIMIT` และ `chat_usage`)
- [x] รอบ 1: tools อ่านข้อมูล (`count_applications`, `list_applications`, `get_application_detail`, `check_duplicate`, `get_upcoming_tasks`, `get_statistics`, `search_help`)
- [x] รอบ 2: ร่างอีเมล คำแนะนำ สรุปและเปรียบเทียบ
- [x] รอบ 3: การแก้ไข/สร้างรายการที่เสนอ + การ์ดแก้ไขฟิลด์ inline และกดยืนยัน (`propose_change` รองรับ `update_interview` และ `propose_create_application` พร้อมเช็กซ้ำอัตโนมัติ ไม่แก้ DB เอง ยืนยันผ่าน API ปกติ)
- [x] แชทวิเคราะห์รูปภาพและโต้ตอบขอข้อมูลเพิ่ม: รองรับแนบ/วาง/ลากรูปภาพ (JPEG/PNG/WebP สูงสุด 3 รูป ไม่เก็บไฟล์ถาวรบน server) ให้ AI แยกประเภทภาพ ตารางเวลา และถามกลับเมื่อข้อมูลไม่ครบ
- [x] ชุดคำถามทดสอบ 30–50 ข้อ รวมคำถามที่ไม่มีข้อมูล คำถามนอกเรื่อง โน้ตที่มีข้อความสั่ง AI และกรณีผู้ใช้ส่ง URL ภายนอกพร้อมคำขอบันทึก/ลงเวลาด้วยภาษาทางการ (รันผ่านครบทั้ง 36 ข้อ + integration test ของ vision/create_application/update_interview/external-URL กับ PostgreSQL ใน `backend/internal/chat/handler_test.go` และ `engine_test.go`)

### Acceptance criteria (Phase 7)

- [x] `user_id` มาจาก session เท่านั้น และ tool ไม่รับ `user_id` เป็น argument (ตรวจด้วย `TestToolDefinitionsHaveNoUserIDAndNoDestructiveTools` และ `TestEngineRunsToolLoopAndComputesSourceAndLinks`)
- [x] ตัวเลขทุกตัวในคำตอบมาจากผลของ tool (ผ่าน integration/eval suite กับ PostgreSQL ใน `TestChatToolsUserIsolationAndEndToEndFlow` และ `TestChatEvaluationSuite36Questions`)
- [x] คำถามที่ไม่มีข้อมูลได้คำตอบว่าไม่มี และไม่เดาวันที่หรือผลการสมัคร (ผ่าน `TestChatEvaluationSuite36Questions`, `TestEngineExternalURLAndFormalTonePrompt` และ `TestChatExternalURLIntakeChecksDuplicateWithoutFetchingOrMutating`)
- [x] แชทลบงานหรือส่งอีเมลไม่ได้ และรอบ 3 บันทึกเฉพาะหลังผู้ใช้กดยืนยัน (ผ่าน Go DB/integration tests และ Playwright E2E `frontend/e2e/chat.spec.ts` ทั้ง desktop และ mobile)
- [x] คำตอบมีป้ายบอกว่ามาจากข้อมูลผู้ใช้หรือเป็นคำแนะนำทั่วไป (และแบบผสม)

**Tests:** Go test ของแต่ละ tool และการแยกข้อมูลระหว่างผู้ใช้ รันชุดคำถาม 30–50 ข้อ แล้วบันทึกผลจริงของทุกข้อ

---

## Decisions

| วันที่ | เรื่อง | ข้อสรุป | สถานะ |
| --- | --- | --- | --- |
| 2026-12-17 | ผู้ใช้ | ทุกคนที่สมัครงานหรือฝึกงาน บัญชีแบบเดียว ไม่มี role นักศึกษา | [ตกลงแล้ว] |
| 2026-12-17 | กลุ่มผู้ใช้แรก | เริ่มหาผู้ใช้จากนักศึกษาก่อน | [ตกลงแล้ว] |
| 2026-12-17 | แชทผู้ช่วย | เป็นฟีเจอร์ที่ต้องมี และตอบได้กว้างกว่าการนับใบสมัคร | [ตกลงแล้ว] |
| 2026-12-17 | LINE และ SMS | ตัดออกจาก MVP | [ตกลงแล้ว] |
| 2026-12-17 | ช่องทางแจ้งเตือน | อีเมลอย่างเดียว และมีสวิตช์เดียวคุมทุกเรื่อง | [ตกลงแล้ว] |
| 2026-12-17 | ชื่อโปรเจกต์ | JobJum | [ตกลงแล้ว] |
| 2026-12-17 | เป้าหมาย | เปิดให้คนอื่นใช้จริง ไม่มีกำหนดส่ง | [ตกลงแล้ว] |
| 2026-12-17 | ปัญหาหลัก | ถ้าต้องเลือกข้อเดียว ให้กันยื่นซ้ำสำคัญที่สุด | [ตกลงแล้ว] |
| 2026-12-17 | Phase 0 | ตัดออกจากแผน และเริ่มที่ Phase 1 ความเสี่ยงที่ยอมรับคือปัญหาใน DESIGN.md › A1 ยังไม่ได้ยืนยันกับผู้ใช้จริง จึงย้ายคำถามหลักไปถามตอนทดสอบ mockup ใน Phase 1 | [ตกลงแล้ว] |
| 2026-12-17 | Phase 1 | ตัด Mockup ออกจากแผน และเริ่มที่ Phase 2 ย้ายการทดสอบกับผู้ใช้และคำถามหลักไป Phase 3 ย้ายการตั้ง color tokens และตรวจ contrast ไป Phase 2 ความเสี่ยงที่ยอมรับคือ flow หลักและปัญหาใน DESIGN.md › A1 จะได้ตรวจกับผู้ใช้หลังเขียนโค้ดแล้ว | [ตกลงแล้ว] |
| 2026-12-17 | Skills | ติดตั้ง `frontend-design` เป็น design skill หลัก และใช้ skill ตามตารางใน [AGENTS.md](AGENTS.md#skill-selection) | [ตกลงแล้ว] |
| 2026-12-17 | เอกสารหลัก | ใช้ 5 ไฟล์นี้เป็นแหล่งอ้างอิงหลัก ส่วน project brief เก็บไว้เป็นที่มาเท่านั้น | [ตกลงแล้ว] |
| 2026-12-17 | หน้าตา | Modern SaaS Dashboard แบบ Premium & Minimal โทน navy + น้ำเงิน ตามภาพอ้างอิงของเจ้าของโปรเจกต์ ชื่อแบรนด์ยังเป็น JobJum | [ตกลงแล้ว] |
| 2026-12-17 | Theme | มี light และ dark และสลับได้ด้วยปุ่มบน header | [ตกลงแล้ว] |
| 2026-12-17 | การกรอกข้อมูล | กรอกหรือแก้ข้อมูลผ่าน popup ทั้งหมด และ popup เพิ่มงานเริ่มที่ขั้นเช็กซ้ำ | [ตกลงแล้ว] |
| 2026-12-17 | ปุ่มบน header | ใช้ปุ่มทางลัดไป "ต้องทำวันนี้" แทนกระดิ่ง และไม่มีระบบแจ้งเตือนในแอป | [ตกลงแล้ว] |
| 2026-12-17 | โลโก้บริษัท | ไม่แสดงโลโก้บริษัท | [ตกลงแล้ว] |
| 2026-12-17 | ชื่อสถานะ | ใช้ข้อความภาษาไทยตาม [DESIGN.md › A6](DESIGN.md#a6-สถานะใบสมัคร-ข้อเสนอ) | [ตกลงแล้ว] |
| 2026-12-17 | ข้อมูลใบสมัคร | เพิ่มสถานที่ เงินเดือน และแท็บเอกสาร ส่วนที่เก็บไฟล์ยังไม่ตัดสินใจ (Open question ข้อ 17) | [ตกลงแล้ว] |
| 2026-12-17 | แชทผู้ช่วย UI | ใช้ popup แบบหน้าต่างแชทข้อความ ไม่มีหน้าแยก | [ตกลงแล้ว] |
| 2026-12-17 | รูปแบบปี | แสดงเป็นคริสต์ศักราช | [ตกลงแล้ว] |
| 2026-12-17 | ภาษา UI | รองรับภาษาไทยและภาษาอังกฤษด้วย `react-i18next` (เพิ่มเข้า stack แล้ว) | [ตกลงแล้ว] |
| 2026-12-17 | โหลดฟอนต์ | self-host ด้วย Fontsource (เพิ่มเข้า stack แล้ว) | [ตกลงแล้ว] |
| 2026-12-17 | ฟอนต์ | `Inter Variable` สำหรับภาษาอังกฤษ ตัวเลข และ UI และ `Noto Sans Thai Variable` สำหรับภาษาไทย | [ตกลงแล้ว] |
| 2026-12-17 | Stack (Open question ข้อ 5) | ยืนยันตาม [README.md › เทคโนโลยี](README.md#เทคโนโลยีที่วางแผนไว้) | [ตกลงแล้ว] |
| 2026-12-17 | วาง frontend กับ API (Open question ข้อ 8) | ตอน dev ใช้ Vite proxy ส่ง `/api` ไปที่ Go API ให้อยู่ origin เดียวกัน ส่วน production ตัดสินใจใน Phase 6 | [ตกลงแล้ว] |
| 2026-12-17 | Dependency นอก stack | อนุมัติ `openapi-typescript`, ESLint + `typescript-eslint`, Vitest, `github.com/coreos/go-oidc/v3` + `golang.org/x/oauth2` | [ตกลงแล้ว] |
| 2026-12-17 | โดเมนกลางและ similarity threshold (Open question ข้อ 11) | agent ร่างค่าเริ่มต้นจากชุดข้อมูลทดสอบ แล้วติดป้าย [ข้อเสนอ] ไว้ให้เจ้าของโปรเจกต์ยืนยัน | [ตกลงแล้ว] |
| 2026-12-17 | แท็บเอกสาร (Open question ข้อ 17) | ยังไม่ทำตาราง `application_documents` และยังไม่แสดงแท็บเอกสารใน Phase 2–5 | [ตกลงแล้ว] |
| 2026-12-17 | หนังสือจากมหาวิทยาลัย (Open question ข้อ 4) | ใส่เป็นรายการ Checklist ธรรมดาที่ไม่ผูกกับลำดับการยื่น ส่วนลำดับจริงยังเปิดอยู่ | [ตกลงแล้ว] |
| 2026-12-17 | Commit | commit เมื่อจบแต่ละ phase บน `develop` ด้วยข้อความ `feat(phase-N): ...` และไม่ push | [ตกลงแล้ว] |
| 2026-12-17 | เวอร์ชันเครื่องมือ (Phase 2) | ตรวจจาก npm registry, Go module proxy และ Docker Hub วันที่ 2026-12-17: Go 1.27.4, Node 24.22.3, PostgreSQL `18.7-alpine` (ไม่ใช้ 19.0 เพราะเพิ่งออกตัวแรก), Echo v5.5.0, pgx v5.13.0, goose v3.30.2, sqlc v1.31.1, go-oidc v3.22.0, x/oauth2 v0.38.0, React 19.3.1, Vite 8.4.4, TypeScript 5.9.3 (ไม่ใช้ 7.0.2 เพราะ `typescript-eslint` รองรับ `<6.1.0` และ `openapi-typescript` ต้องการ `^5.x`), Tailwind CSS 4.3.5, React Router 8.5.5, TanStack Query 5.108.7, react-i18next 18.0.3, i18next 27.2.13, Zod 4.6.7, React Hook Form 7.93.0, Playwright 1.66.0, Vitest 5.1.2, ESLint 10.17.0 | [ข้อเสนอ] |
| 2026-12-17 | ค่า similarity threshold และโดเมนกลาง (Phase 3) | ใช้ `pg_trgm` threshold `0.4` และรายการโดเมนกลาง (เว็บหางาน/ATS/แบบฟอร์ม/อีเมลฟรี) ใน `backend/internal/duplicatecheck/normalize.go` จากชุดทดสอบ `check_test.go` | [ข้อเสนอ] |
| 2026-12-17 | Resend idempotency, unsubscribe และ GitHub Actions schedule (Phase 5) | ตรวจจากเอกสาร Resend และ GitHub Actions: ส่ง HTTP header `Idempotency-Key` (Resend เก็บ 24 ชม. สูงสุด 256 ตัวอักษร) คู่กับ `List-Unsubscribe` และ `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) ส่วน GitHub Actions `schedule` เป็น best-effort อาจเริ่มช้าหรือถูกข้ามช่วงโหลดสูง จึงเพิ่ม `workflow_dispatch` ไว้รันเองได้ | [ข้อเสนอ] |
| 2026-12-18 | ลำดับ Phase 7 | เริ่มทำ Phase 7 (แชทผู้ช่วยรอบ 1–3) ก่อน Phase 6 | [ตกลงแล้ว] |
| 2026-12-18 | ผู้ให้บริการ AI (Open question ข้อ 6) | ใช้ OpenAI-compatible Chat Completions API ผ่าน `net/http` ของ Go ไม่เพิ่ม dependency ตั้ง `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` ผ่าน env | [ตกลงแล้ว] |
| 2026-12-18 | โควตาและรอบ tool call ของแชท (Open question ข้อ 9) | มีกลไกนับ `chat_usage` และบังคับเพดานรายวันผ่าน `CHAT_DAILY_LIMIT` โดยค่าเริ่มต้นคือ `0` (ไม่จำกัด) และไม่จำกัดจำนวนรอบ tool call (หยุดเมื่อ AI ตอบหรือ request ถูกยกเลิก) | [ตกลงแล้ว] |
| 2026-12-18 | ประวัติแชทและแหล่ง `search_help` (Open question ข้อ 10, 16) | ไม่เก็บประวัติแชทที่ server (ส่งจาก client เฉพาะหน้าต่างปัจจุบัน) และใช้ไฟล์ help คงที่ใน backend (`backend/internal/chat/help.go`) | [ตกลงแล้ว] |
| 2026-12-18 | Popup เพิ่มงาน (แทนข้อตกลงเดิมเรื่องขั้นเช็กซ้ำใน popup) | กด "เพิ่มงาน" เปิดเข้าฟอร์มกรอกใบสมัครทันทีโดยตัดขั้น `1. เช็กซ้ำ` ออก และแสดงแถบเตือนซ้ำแบบเงียบ (debounced inline banner) เฉพาะเมื่อพบรายการเดิมหรือชื่อคล้ายโดยไม่บล็อกการบันทึก ส่วนกล่อง "เช็กก่อนยื่น" บนหน้า `/app` ยังคงอยู่ตามเดิม | [ตกลงแล้ว] |
| 2026-12-18 | แชทวิเคราะห์รูปภาพและสร้าง/แก้ไขรายการ | ใช้แนวทาง Chat + Vision แบบไม่เก็บไฟล์รูปถาวรบน server (สูงสุด 3 รูป/ข้อความ, JPEG/PNG/WebP, ตรวจ magic bytes และจำกัด 2 MB/รูป), แยก tool `propose_create_application` พร้อมเช็กซ้ำอัตโนมัติ, รองรับ `update_interview`, ถามกลับเมื่อข้อมูลไม่ครบ และแก้ไขฟิลด์ inline บนการ์ดก่อนกดยืนยัน | [ตกลงแล้ว] |
| 2026-12-19 | ตัด `ประเภทงานที่สนใจ` และ `OnboardingDialog` ออก | เข้าใช้ครั้งแรกไปหน้า `/app` ทันที และลบส่วน `ประเภทงานที่สนใจ` ออกจากหน้า `/app/settings` โดยให้ popup เพิ่มงานจำค่า `job_type` จากใบสมัครล่าสุดที่ผู้ใช้บันทึกแทน (แยกตามผู้ใช้ใน `localStorage` พร้อม fallback จากใบสมัครล่าสุดในระบบ หรือ `full_time`) คงคอลัมน์ DB `users.default_job_types` และ `users.onboarded` ไว้ก่อนโดยยังไม่ลบ schema | [ตกลงแล้ว] |

### ข้อเสนอที่ agent เพิ่มระหว่างเขียนเอกสาร

รายการนี้ไม่อยู่ใน project brief และยังไม่ได้รับการยืนยัน

- ตาราง `sessions` และ `chat_usage` ([DESIGN.md › B4](DESIGN.md#b4-data-model-ข้อเสนอ))
- วันที่ที่ไม่มีเวลาเก็บเป็น `date` ตามปฏิทิน `Asia/Bangkok` ส่วนเวลาที่มีชั่วโมงเก็บเป็น UTC
- ลิงก์ปิดการแจ้งเตือนแยกเป็น `GET` หน้ายืนยัน และ `POST` ปิดจริง
- ค่าเริ่มต้นของ popup เพิ่มงานคือ "ยื่นแล้ว" (`waiting`) และวันยื่นเป็นวันนี้
- ผู้ใช้เลือกสถานะนอกลำดับปกติได้เพื่อแก้ข้อมูลที่บันทึกผิด
- รายการ "ใกล้ถึงกำหนด" ดูล่วงหน้า 7 วัน
- เป้าหมาย accessibility คือ WCAG 2.2 AA
- เตือนติดตามผลเฉพาะใบสมัครสถานะ `waiting`
- ใช้ PKCE ใน OIDC ตรวจ `Origin` เพื่อกัน CSRF และใช้ UUID เป็น `id`
- ผลการส่งอีเมลที่ไม่แน่ชัดบันทึกเป็น `unknown` และไม่ส่งซ้ำอัตโนมัติ
- color tokens, radius, ลำดับ font stack, `tabular-nums` และการจำธีมใน `localStorage` ([DESIGN.md › A12](DESIGN.md#a12-แนวทางหน้าตา))
- ลำดับส่วนในหน้า `/app` ที่มีแถวสรุป donut chart และใบสมัครล่าสุด
- คอลัมน์ `location`, `salary_min`, `salary_max` และตาราง `application_documents`
- ไม่ใช้ popup กับการติ๊ก Checklist สวิตช์ และตัวกรอง และถามก่อนปิด popup ที่ยังไม่บันทึก
- ภาษาเริ่มต้นเป็นไทย, ปุ่มเลือกภาษาบน header, คอลัมน์ `users.locale`, ชื่อสถานะและข้อความภาษาอังกฤษ ([DESIGN.md › A13](DESIGN.md#a13-ภาษาและ-i18n))
- (Phase 2) ตาราง `oauth_flows` เก็บ hash ของ `state` คู่กับ `nonce` และ PKCE verifier แบบใช้ครั้งเดียว อายุ 10 นาที และผูกกับ browser ด้วย cookie `jj_oauth_state`
- (Phase 2) คอลัมน์ `users.onboarded` และ `users.picture_url` และ session อายุ 30 วัน
- (Phase 2) fake OIDC provider (`backend/cmd/fakeoidc`) สำหรับ dev และ E2E เท่านั้น เพื่อให้ทดสอบ flow login จริงได้โดยไม่มี credential ของ Google
- (Phase 2) กัน CSRF ด้วยการตรวจ `Origin` ของ `POST`/`PATCH`/`DELETE` ทุกตัวใต้ `/api` ยกเว้น `/api/internal/*`, จำกัด body 1 MB และใส่ security headers
- (Phase 2) token สีเพิ่มเติม: `input-border`, `primary-soft`, `danger`, สีสถานะ 5 กลุ่ม และสีประเภทเหตุการณ์ 3 แบบ ส่วน `primary-foreground` ของ dark เป็น `#0B1220` เพราะข้อความขาวบน `#3B82F6` ได้ 3.68:1 ไม่ผ่าน AA

## Open questions

ข้อ 1–7 มาจาก project brief ข้อ 8 เป็นต้นไปพบระหว่างเขียนเอกสาร คำถามเหล่านี้ไม่ต้องรอคำตอบก่อนเริ่มงาน ยกเว้นข้อที่ระบุไว้ใน Dependencies

| # | คำถาม | กระทบ Phase | สถานะ |
| --- | --- | --- | --- |
| 1 | ชื่อเว็บคืออะไร | ทุก phase | ตอบแล้ว: JobJum (ดู [Decisions](#decisions)) |
| 2 | ทำเพื่อส่งวิชา ส่งแข่ง หรือเปิดใช้จริง และมีกำหนดส่งเมื่อไหร่ | ลำดับและขนาดงาน, 6 | ตอบแล้ว: เปิดใช้จริง ไม่มีกำหนด (ดู [Decisions](#decisions)) |
| 3 | ต้องรองรับการสมัครเข้ามหาวิทยาลัยด้วยไหม (ตอนนี้ถือว่าไม่รวม) | 3, 4 | [ยังไม่ตัดสินใจ] |
| 4 | หนังสือจากมหาวิทยาลัยต้องขอก่อนหรือหลังยื่นบริษัท | 4 | ตอบบางส่วน: ใน MVP เป็นรายการที่ไม่ผูกลำดับ (ดู [Decisions](#decisions)) ส่วนลำดับจริง [ยังไม่ตัดสินใจ] |
| 5 | ยืนยัน stack ใน [README.md › เทคโนโลยี](README.md#เทคโนโลยีที่วางแผนไว้) หรือไม่ | 2 | ตอบแล้ว: ยืนยันตาม README.md (ดู [Decisions](#decisions)) |
| 6 | ใช้ผู้ให้บริการ AI เจ้าไหน และงบต่อเดือนเท่าไร | 7 | ตอบบางส่วน: ใช้ OpenAI-compatible ผ่าน `net/http` (ดู [Decisions](#decisions)) ส่วนงบต่อเดือน [ยังไม่ตัดสินใจ] |
| 7 | โทนสี theme และฟอนต์ภาษาไทย | 2 | ตอบแล้ว: โทน navy + น้ำเงิน, light/dark, `Inter Variable` + `Noto Sans Thai Variable` (ดู [Decisions](#decisions)) |
| 8 | วาง frontend กับ API อย่างไรให้ session cookie ใช้ได้บน Render (custom domain เดียวกันหรือส่งต่อ `/api`) | 2 | ตอบบางส่วน: dev ใช้ Vite proxy (ดู [Decisions](#decisions)) ส่วน production [ยังไม่ตัดสินใจ] จนถึง Phase 6 |
| 9 | จำนวนคำถามแชทต่อวัน และจำนวนรอบ tool call สูงสุด | 7 | ตอบแล้ว: มีกลไกเพดานรายวันผ่าน `CHAT_DAILY_LIMIT` ค่าเริ่มต้น `0` (ไม่จำกัด) และไม่จำกัดรอบ tool call (ดู [Decisions](#decisions)) |
| 10 | เก็บประวัติแชทไว้ที่ server หรือไม่ | 7 | ตอบแล้ว: ไม่เก็บที่ server (ดู [Decisions](#decisions)) |
| 11 | รายการโดเมนกลางทั้งหมด และค่า similarity threshold ของชื่อบริษัท | 3 | ตอบบางส่วน: ใช้ค่าเริ่มต้น [ข้อเสนอ] ที่ agent ร่างใน Phase 3 (ดู [Decisions](#decisions)) รอเจ้าของโปรเจกต์ยืนยันค่า |
| 12 | ถ้า job แจ้งเตือนไม่ได้รันในวันใด จะส่งย้อนหรือไม่ (ค่าเริ่มต้น: ไม่ส่ง) | 5 | [ยังไม่ตัดสินใจ] |
| 13 | ต้องมีการลบบัญชีและหน้านโยบายความเป็นส่วนตัวไหม | 6 | [ยังไม่ตัดสินใจ] |
| 14 | แสดงปีเป็นพุทธศักราชหรือคริสต์ศักราช | 3 | ตอบแล้ว: คริสต์ศักราช (ดู [Decisions](#decisions)) |
| 15 | เกณฑ์ตัวเลขที่ถือว่า Phase 6 ผ่าน | 6 | [ยังไม่ตัดสินใจ] |
| 16 | แหล่งเนื้อหาสำหรับ tool `search_help` | 7 | ตอบแล้ว: ไฟล์ help คงที่ใน backend (`backend/internal/chat/help.go`) (ดู [Decisions](#decisions)) |
| 17 | แท็บเอกสาร: เก็บไฟล์ที่ไหน จำกัดชนิดและขนาดไฟล์เท่าไร และทำใน phase ไหน | 3 ขึ้นไป | ตอบบางส่วน: ไม่ทำใน Phase 2–5 (ดู [Decisions](#decisions)) ส่วนที่เก็บไฟล์และ phase [ยังไม่ตัดสินใจ] |
| 18 | ใช้ library i18n ตัวไหน และต้องมีคำแปลภาษาอังกฤษครบภายใน phase ไหน | 2 ขึ้นไป | ตอบบางส่วน: ใช้ `react-i18next` (ดู [Decisions](#decisions)) ส่วน phase ที่คำแปลต้องครบ [ยังไม่ตัดสินใจ] |
| 19 | โหลดฟอนต์แบบ self-host หรือ CDN และใช้ package ตัวไหน | 2 | ตอบแล้ว: self-host ด้วย Fontsource (ดู [Decisions](#decisions)) |
