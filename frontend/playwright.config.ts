import { defineConfig, devices } from "@playwright/test";

// E2E รันกับฐานข้อมูล jobjum_e2e และ fake OIDC provider บนเครื่อง ไม่มีการเรียก Google จริง
// ต้องเปิด PostgreSQL ด้วย `docker compose up -d` ก่อน
const ports = { web: 15173, api: 18080, idp: 19400 };
const baseURL = `http://localhost:${ports.web}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, locale: "th-TH", timezoneId: "Asia/Bangkok", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `go run ./cmd/fakeoidc -addr 127.0.0.1:${ports.idp}`,
      cwd: "../backend",
      url: `http://127.0.0.1:${ports.idp}/.well-known/openid-configuration`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: "go run ./cmd/api",
      cwd: "../backend",
      url: `http://127.0.0.1:${ports.api}/api/healthz`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        APP_ENV: "development",
        PORT: String(ports.api),
        DATABASE_URL: "postgres://jobjum:jobjum_local_dev@127.0.0.1:54329/jobjum_e2e?sslmode=disable",
        APP_BASE_URL: baseURL,
        OIDC_ISSUER: `http://127.0.0.1:${ports.idp}`,
        // ค่าของ fake provider สำหรับ dev เท่านั้น ไม่ใช่ credential ของ Google
        GOOGLE_CLIENT_ID: "jobjum-dev",
        GOOGLE_CLIENT_SECRET: "jobjum-dev-secret",
      },
    },
    {
      command: `npx vite --port ${ports.web} --strictPort`,
      url: baseURL,
      timeout: 120_000,
      reuseExistingServer: false,
      env: { JOBJUM_API_URL: `http://127.0.0.1:${ports.api}` },
    },
  ],
});
