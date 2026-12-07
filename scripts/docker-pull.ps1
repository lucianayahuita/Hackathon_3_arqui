# Correr el DÍA ANTERIOR (lección 3): descarga todas las imágenes para no perder tiempo en la hackathon.
$raiz = Split-Path -Parent $PSScriptRoot
docker compose -f "$raiz\docker-compose.yml" --profile tools pull
docker pull node:22-alpine
Write-Host "Imagenes listas. Prueba: docker compose up -d ; docker compose ps" -ForegroundColor Green
