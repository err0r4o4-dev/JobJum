# JobJum

เว็บติดตามการสมัครงานสำหรับทุกคนที่สมัครงานหรือฝึกงาน ช่วยให้รู้ว่ายื่นที่ไหนไปแล้ว ต้องรอถึงเมื่อไหร่ และต้องทำอะไรต่อ

> **สถานะ: กำลังพัฒนา** รันบนเครื่องได้ ยังไม่ได้ deploy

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

stack นี้ยืนยันแล้ว **[ตกลงแล้ว]** ([Decisions](PLANS.md#decisions)) ยกเว้นแถวที่ติดป้ายอื่น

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
| ทดสอบ | Go test, Playwright, Docker Compose, Vitest |
| เครื่องมือเสริมที่อนุมัติแล้ว | `openapi-typescript`, ESLint + `typescript-eslint`, `go-oidc` + `golang.org/x/oauth2` |
| AI | ผู้ให้บริการที่รองรับ tool calling **[ยังไม่ตัดสินใจ]** |

## สถานะโปรเจกต์

ดูสถานะของทุก phase ใน [PLANS.md](PLANS.md) และคำสั่งทั้งหมดใน [AGENTS.md › Quality Gates](AGENTS.md#quality-gates)

## รันบนเครื่อง

ต้องมี Docker Desktop เท่านั้น

```powershell
docker compose up -d --build --wait
```

แล้วเปิด `http://localhost:5173` ถ้าไม่ได้ตั้ง `GOOGLE_CLIENT_ID` ใน `.env` ระบบจะใช้ fake OIDC provider ใน container แทน Google ซึ่งให้ login เป็นอีเมลใดก็ได้ ใช้สำหรับ dev เท่านั้น หยุดด้วย `docker compose down`

รัน test ใน container:

```powershell
docker compose run --rm backend-test    # go vet, gofmt, go test -p 1 กับฐาน jobjum_test
docker compose run --rm frontend-test   # lint, typecheck, vitest
```

### Environment variables ของ API

ตั้งค่าใน environment ของ shell หรือของ Render เท่านั้น ห้าม commit ค่าจริง

| ตัวแปร | ใช้ทำอะไร | ค่าเริ่มต้น |
| --- | --- | --- |
| `APP_ENV` | `development` หรือ `production` | `development` |
| `PORT` | พอร์ตของ API | `8080` |
| `DATABASE_URL` | PostgreSQL connection string | ต้องตั้ง |
| `APP_BASE_URL` | origin ของ frontend ใช้สร้าง redirect URL และตรวจ `Origin` | `http://localhost:5173` |
| `OIDC_ISSUER` | issuer ของ OIDC | `https://accounts.google.com` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | credential ของ Google OAuth client | ต้องตั้ง |
| `SESSION_COOKIE_SECURE` | ใส่ `Secure` ให้ cookie (production ต้องเป็น `true`) | `true` ใน production |
| `AUTO_MIGRATE` | รัน goose migration ตอนเริ่ม | `true` ใน development |

Google OAuth client ต้องตั้ง redirect URI เป็น `<APP_BASE_URL>/api/auth/google/callback`

บนเครื่อง ให้คัดลอก `.env.example` เป็น `.env` แล้วใส่ `GOOGLE_CLIENT_ID` กับ `GOOGLE_CLIENT_SECRET` และตั้ง `OIDC_ISSUER=https://accounts.google.com` จากนั้น Docker Compose จะอ่าน `.env` ให้เอง

## เอกสาร

| ไฟล์ | เนื้อหา |
| --- | --- |
| [DESIGN.md](DESIGN.md) | UX/UI และ system design |
| [PLANS.md](PLANS.md) | phase, งาน, Decisions, Open questions |
| [AGENTS.md](AGENTS.md) | กติกาสำหรับ AI agent |
| [CLAUDE.md](CLAUDE.md) | กติกาเฉพาะ Claude Code |
