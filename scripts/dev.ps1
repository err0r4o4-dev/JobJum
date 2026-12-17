# รัน JobJum บนเครื่อง: PostgreSQL (Docker), API (Go), frontend (Vite)
# ถ้าไม่ได้ตั้ง GOOGLE_CLIENT_ID ไว้ จะใช้ fake OIDC provider บน 127.0.0.1:9400 แทน Google
# ใช้กับ PowerShell 7: pwsh ./scripts/dev.ps1   (กด Ctrl+C เพื่อหยุดทั้งหมด)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

. "$PSScriptRoot/env.ps1"
$loaded = Import-DotEnv -Path "$root/.env"
if ($loaded.Count -gt 0) { Write-Host "โหลดจาก .env: $($loaded -join ', ')" }

docker compose -f "$root/docker-compose.yml" up -d --wait db | Out-Null

if (-not $env:DATABASE_URL) {
    $env:DATABASE_URL = "postgres://jobjum:jobjum_local_dev@127.0.0.1:54329/jobjum?sslmode=disable"
}
$env:APP_BASE_URL = if ($env:APP_BASE_URL) { $env:APP_BASE_URL } else { "http://localhost:5173" }
if (-not $env:EMAIL_SENDER) { $env:EMAIL_SENDER = "log" }

$procs = @()
if (-not $env:GOOGLE_CLIENT_ID) {
    Write-Host "GOOGLE_CLIENT_ID ไม่ได้ตั้งไว้ ใช้ fake OIDC provider (dev only)"
    $env:OIDC_ISSUER = "http://127.0.0.1:9400"
    $env:GOOGLE_CLIENT_ID = "jobjum-dev"
    $env:GOOGLE_CLIENT_SECRET = "jobjum-dev-secret"
    $procs += Start-Process go -ArgumentList "run", "./cmd/fakeoidc" -WorkingDirectory "$root/backend" -NoNewWindow -PassThru
}
elseif (-not $env:GOOGLE_CLIENT_SECRET) {
    throw "ตั้ง GOOGLE_CLIENT_ID แล้วแต่ไม่มี GOOGLE_CLIENT_SECRET (ดู .env.example)"
}
else {
    $issuer = if ($env:OIDC_ISSUER) { $env:OIDC_ISSUER } else { "https://accounts.google.com" }
    Write-Host "ใช้ OIDC provider: $issuer"
}
$procs += Start-Process go -ArgumentList "run", "./cmd/api" -WorkingDirectory "$root/backend" -NoNewWindow -PassThru

try {
    Push-Location "$root/frontend"
    npm run dev
}
finally {
    Pop-Location
    foreach ($p in $procs) {
        if (-not $p.HasExited) { Stop-Process -Id $p.Id -ErrorAction SilentlyContinue }
    }
    # go run สร้าง process ลูก ให้หยุด binary ที่ build ไว้ชั่วคราวด้วย
    Get-Process api, fakeoidc -ErrorAction SilentlyContinue | Stop-Process -ErrorAction SilentlyContinue
}
