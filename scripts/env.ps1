# อ่านไฟล์ .env แบบ KEY=VALUE แล้วตั้งเป็น environment variable ของ process นี้
# ไม่เขียนทับค่าที่ตั้งไว้ใน shell อยู่แล้ว และข้ามบรรทัดว่าง คอมเมนต์ และค่าว่าง
function Import-DotEnv {
    param([Parameter(Mandatory)][string]$Path)

    if (-not (Test-Path -LiteralPath $Path)) { return @() }

    $loaded = @()
    foreach ($raw in Get-Content -LiteralPath $Path -Encoding utf8) {
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith("#")) { continue }
        if ($line.StartsWith("export ")) { $line = $line.Substring(7).TrimStart() }

        $eq = $line.IndexOf("=")
        if ($eq -lt 1) { continue }

        $key = $line.Substring(0, $eq).Trim()
        $value = $line.Substring($eq + 1).Trim()
        if ($value.Length -ge 2 -and (
                ($value.StartsWith('"') -and $value.EndsWith('"')) -or
                ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        if (-not $value) { continue }
        if ([Environment]::GetEnvironmentVariable($key)) { continue }

        [Environment]::SetEnvironmentVariable($key, $value)
        $loaded += $key
    }
    return $loaded
}
