# После однократного входа в GitHub загружает репозиторий на GitHub.
# Запуск из корня mirror_formfix:
#   powershell -ExecutionPolicy Bypass -File scripts/upload-to-github.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

$gh = Get-Command gh -ErrorAction SilentlyContinue
if (-not $gh) {
    Write-Host "Установите GitHub CLI: winget install GitHub.cli"
    exit 1
}

gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Сначала войдите в GitHub (откроется браузер):"
    gh auth login -h github.com -p https -w
}

$repoName = "mirror-formfix"
$exists = gh repo view $repoName 2>$null
if ($LASTEXITCODE -ne 0) {
    gh repo create $repoName --public --source=. --remote=origin --description "Formfix static mirror + Netlify"
} else {
    if (-not (git remote get-url origin 2>$null)) {
        $user = (gh api user -q .login)
        git remote add origin "https://github.com/$user/$repoName.git"
    }
}

git -c core.longpaths=true push -u origin HEAD
if ($LASTEXITCODE -eq 0) {
    gh repo view --web
    Write-Host "Готово. Подключите репозиторий в Netlify: Import from Git."
}
