# Levanta TODO en orden (lección 9): BD/Redpanda -> db:setup -> start:dev de cada servicio -> front.
# Uso:  .\scripts\dev-all.ps1              (todo)
#       .\scripts\dev-all.ps1 -Solo 1,2     (solo esos servicios + front)
#       .\scripts\dev-all.ps1 -PlanB         (EVENTS_MODE=http, sin Kafka)
#       .\scripts\dev-all.ps1 -SinFront -SinSetup
param(
  [int[]]$Solo = @(1, 2, 3, 4, 5, 6),
  [switch]$PlanB,
  [switch]$SinFront,
  [switch]$SinSetup
)
$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot

Write-Host "== 1/4 Docker: Postgres (:5433) + Redpanda (:9092)" -ForegroundColor Cyan
docker compose -f "$raiz\docker-compose.yml" up -d postgres redpanda
if ($LASTEXITCODE -ne 0) { throw "Docker no respondio. Abre Docker Desktop y reintenta." }

Write-Host "   esperando Postgres..." -NoNewline
for ($i = 0; $i -lt 40; $i++) {
  docker exec hack-postgres pg_isready -U hack *> $null
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep -Seconds 1; Write-Host "." -NoNewline
}
Write-Host " ok"

foreach ($n in $Solo) {
  $dir = "$raiz\services\ms-modulo$n"
  if (-not (Test-Path "$dir\.env")) { Copy-Item "$dir\.env.example" "$dir\.env" }
  if (-not (Test-Path "$dir\node_modules")) {
    Write-Host "== npm ci en ms-modulo$n" -ForegroundColor Cyan
    Push-Location $dir; npm ci --no-audit --no-fund; Pop-Location
  }
  if (-not $SinSetup) {
    Write-Host "== 2/4 db:setup ms-modulo$n" -ForegroundColor Cyan
    Push-Location $dir; npm run db:setup; Pop-Location
  }
}

Write-Host "== 3/4 Servicios (una ventana por servicio)" -ForegroundColor Cyan
foreach ($n in $Solo) {
  $dir = "$raiz\services\ms-modulo$n"
  $modo = if ($PlanB) { '$env:EVENTS_MODE="http"; ' } else { '' }
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='ms-modulo$n :300$n'; cd '$dir'; $modo npm run start:dev"
}

if (-not $SinFront) {
  Write-Host "== 4/4 Front (http://localhost:3000)" -ForegroundColor Cyan
  $web = "$raiz\apps\web"
  if (-not (Test-Path "$web\node_modules")) { Push-Location $web; npm ci --no-audit --no-fund; Pop-Location }
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$host.UI.RawUI.WindowTitle='web :3000'; cd '$web'; npm run dev"
}

Write-Host "`nListo. Swagger: http://localhost:300N/docs  ·  Smoke: npm run smoke" -ForegroundColor Green
