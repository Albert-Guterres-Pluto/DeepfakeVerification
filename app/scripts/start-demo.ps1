param(
  [string]$ModelBase,
  [string]$Token,
  [int]$Port = 8080,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$app = Split-Path $PSScriptRoot -Parent

if (-not $ModelBase) {
  $ModelBase = Read-Host 'MODEL_API_BASE（例如 https://xxx.trycloudflare.com）'
}
if (-not $Token) {
  $Token = Read-Host 'MODEL_API_TOKEN'
}

$ModelBase = $ModelBase.Trim().TrimEnd('/')
if (-not $ModelBase.StartsWith('http')) {
  throw 'MODEL_API_BASE 必须以 http:// 或 https:// 开头'
}
if (-not $Token) {
  throw 'MODEL_API_TOKEN 不能为空'
}

Write-Host "检查模型: $ModelBase/openapi.json" -ForegroundColor Cyan
try {
  $openapi = Invoke-WebRequest -Uri "$ModelBase/openapi.json" -UseBasicParsing -TimeoutSec 20
  if ($openapi.StatusCode -ne 200) { throw "HTTP $($openapi.StatusCode)" }
} catch {
  Write-Host "模型不可达：$($_.Exception.Message)" -ForegroundColor Red
  Write-Host '请先启动模型服务并确认隧道地址可访问。' -ForegroundColor Yellow
  exit 1
}

$env:INFERENCE_MODE = 'remote'
$env:STORAGE_MODE = 'json'
$env:MODEL_API_BASE = $ModelBase
$env:MODEL_API_TOKEN = $Token
$env:MODEL_MAX_BYTES = '33554432'
$env:MODEL_TIMEOUT_MS = '180000'
$env:VIDEO_FAKE_THRESHOLD = '1.0'
$env:VIDEO_REAL_THRESHOLD = '4.0'
$env:PORT = "$Port"
$env:HOST = '0.0.0.0'

if (-not (Test-Path (Join-Path $app 'node_modules'))) {
  Write-Host '安装依赖...' -ForegroundColor Cyan
  & npm.cmd ci --no-audit --no-fund
}

Write-Host '启动 BFF...' -ForegroundColor Cyan
$child = Start-Process -FilePath 'powershell.exe' `
  -ArgumentList '-NoExit', '-NoProfile', '-Command', "Set-Location '$app'; npm.cmd start" `
  -PassThru

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 3
    if ($health.health.overall -eq 'ok' -or $health.checks.inference -eq 'remote') {
      $ready = $true
      break
    }
  } catch { }
}

if (-not $ready) {
  Write-Host 'BFF 没有在 30 秒内就绪，请查看新打开窗口的日志。' -ForegroundColor Red
  exit 1
}

Write-Host "BFF 已就绪: http://127.0.0.1:$Port/" -ForegroundColor Green
Write-Host "health: $($health | ConvertTo-Json -Compress)" -ForegroundColor DarkGray
if (-not $NoBrowser) {
  Start-Process "http://127.0.0.1:$Port/"
}
