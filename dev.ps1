$ErrorActionPreference = 'Stop'

# Stable UTF-8 output
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}

$root = $PSScriptRoot
Set-Location $root

$env:NODE_ENV = 'development'
$env:DOTENV_CONFIG_PATH = (Join-Path $root 'BOT\.env')
$env:DOTENV_CONFIG_ENCODING = 'utf8'

Write-Host ''
Write-Host 'Formfix - local dev'
Write-Host 'Site and API: http://127.0.0.1:4000'
Write-Host 'Bot prices: /setprice, list: /listprices'
Write-Host 'KZT->RUB factor: KZT_TO_RUB in BOT\.env (default 0.2)'
Write-Host ''

try { Start-Process 'http://127.0.0.1:4000/' } catch {}

& node (Join-Path $root 'BOT\index.js')

