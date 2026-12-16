# JobJum

เว็บติดตามการสมัครงานสำหรับทุกคนที่สมัครงานหรือฝึกงาน ช่วยให้รู้ว่ายื่นที่ไหนไปแล้ว ต้องรอถึงเมื่อไหร่ และต้องทำอะไรต่อ

> **สถานะ: กำลังวางแผน** ยังไม่มีโค้ด และยังไม่มีฟีเจอร์ที่ใช้งานได้ ทุกอย่างในหน้านี้เป็นแผน

## ปัญหา

คนที่ยื่นสมัครหลายบริษัทมักเจอปัญหาเหล่านี้

1. จำไม่ได้ว่ายื่นที่ไหนไปแล้ว จึงเสี่ยงยื่นซ้ำ
2. ไม่รู้วันปิดรับสมัครหรือวันประกาศผล
3. ไม่รู้ว่าหลังยื่นแล้วต้องทำอะไรต่อ

ระบบรู้เฉพาะงานที่ผู้ใช้บันทึกไว้ จึงออกแบบให้เพิ่มงานได้เร็ว ([รายละเอียด](DESIGN.md#a1-ผู้ใช้และปัญหา))

## ฟีเจอร์

| สถานะ | ฟีเจอร์ |
| --- | --- |
| ใช้งานได้แล้ว | ยังไม่มี |
| วางแผนไว้ใน MVP | เช็กก่อนยื่นเพื่อกันยื่นซ้ำ, บันทึกใบสมัครและอัปเดตสถานะ, หน้าวันนี้ต้องทำอะไร, ปฏิทินและ Checklist, แจ้งเตือนทางอีเมล |
| วางแผนไว้หลัง MVP | แชทผู้ช่วย, ให้ AI ดึงวันที่จากข้อความประกาศ, สถิติเวลาตอบกลับของบริษัท, Browser Extension, LINE และ SMS |
| ไม่ทำ | อ่าน Gmail ของผู้ใช้, scrape เว็บหางาน, ระบบฝั่ง HR, Mobile app |

รายละเอียดหน้าเว็บและ flow อยู่ใน [DESIGN.md](DESIGN.md)

## เทคโนโลยีที่วางแผนไว้

stack นี้เป็น **[ข้อเสนอ]** ยังไม่ได้ยืนยัน ([Open question ข้อ 5](PLANS.md#open-questions))

| ส่วน | ใช้ |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack Query, React Hook Form, Zod |
| i18n | `react-i18next` (ใช้คู่กับ `i18next`) ภาษาไทยและอังกฤษ **[ตกลงแล้ว]** |
| ฟอนต์ | `Inter Variable` และ `Noto Sans Thai Variable` self-host ด้วย Fontsource **[ตกลงแล้ว]** |
| Backend | Go, Echo, pgx, sqlc, goose, OpenAPI |
| Database | PostgreSQL และ `pg_trgm` |
| Login | Google OpenID Connect (`openid email profile`), session ใน `HttpOnly` cookie |
| อีเมล | Resend |
| งานตามเวลา | GitHub Actions เรียก endpoint ที่มี secret วันละครั้ง |
| Deploy | Render (frontend, API) และ Neon (PostgreSQL) |
| ทดสอบ | Go test, Playwright, Docker Compose |
| AI | ผู้ให้บริการที่รองรับ tool calling **[ยังไม่ตัดสินใจ]** |

## สถานะโปรเจกต์

- เอกสารตั้งต้นเขียนเสร็จแล้ว และรอเจ้าของโปรเจกต์ตรวจ
- ขั้นต่อไปคือ Phase 2: ตั้งโปรเจกต์ ฐานข้อมูล และ login
- ยังไม่มีคำสั่งติดตั้งหรือรัน เพราะยังไม่มีโค้ด

ดูทุก phase ใน [PLANS.md](PLANS.md)

## เอกสาร

| ไฟล์ | เนื้อหา |
| --- | --- |
| [DESIGN.md](DESIGN.md) | UX/UI และ system design |
| [PLANS.md](PLANS.md) | phase, งาน, Decisions, Open questions |
| [AGENTS.md](AGENTS.md) | กติกาสำหรับ AI agent |
| [CLAUDE.md](CLAUDE.md) | กติกาเฉพาะ Claude Code |
