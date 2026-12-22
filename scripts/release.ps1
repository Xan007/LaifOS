# Unified, PowerShell 5.1/7+-compatible helper to check, bump, build, package, and optionally publish a LaifOS release.
param(
    [ValidateSet('patch', 'minor', 'major')][string]$Bump,
    [string]$Version,
    [string]$Notes,
    [switch]$SkipBuild,
    [switch]$Publish,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

# Ensure cargo is visible when invoked from a shell without user PATH reloaded.
$cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
if (Test-Path $cargoBin) {
    $env:PATH = "$cargoBin;$env:PATH"
}

function Get-CurrentVersions {
    $tauri = Get-Content 'apps/desktop/src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
    $desktopPkg = Get-Content 'apps/desktop/package.json' -Raw | ConvertFrom-Json
    $cargo = Get-Content 'apps/desktop/src-tauri/Cargo.toml' -Raw
    $cargoVer = [regex]::Match($cargo, '\[package\][\s\S]*?^version\s*=\s*"(\d+\.\d+\.\d+)"', 'Multiline').Groups[1].Value
    $gradle = Get-Content 'apps/mobile/android/app/build.gradle' -Raw
    $androidVer = [regex]::Match($gradle, 'versionName\s+"(\d+\.\d+\.\d+)"').Groups[1].Value
    $androidCode = [regex]::Match($gradle, 'versionCode\s+(\d+)').Groups[1].Value
    return [pscustomobject]@{
        Tauri       = $tauri.version
        DesktopPkg  = $desktopPkg.version
        Cargo       = $cargoVer
        Android     = $androidVer
        AndroidCode = $androidCode
    }
}

function Test-Tool([string]$Name) {
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

$v = Get-CurrentVersions
Write-Host "Versiones actuales:" -ForegroundColor Cyan
Write-Host "  tauri.conf.json : $($v.Tauri)"
Write-Host "  desktop pkg     : $($v.DesktopPkg)"
Write-Host "  Cargo.toml      : $($v.Cargo)"
Write-Host "  Android         : $($v.Android) (versionCode $($v.AndroidCode))"

$aligned = ($v.Tauri -eq $v.DesktopPkg) -and ($v.Tauri -eq $v.Cargo) -and ($v.Tauri -eq $v.Android)
if (-not $aligned) {
    Write-Warning "Las versiones no estan alineadas. Usa 'npm run version:bump -- patch' (o una version X.Y.Z)."
}

$keysDir = Join-Path $env:LOCALAPPDATA 'LaifOS\Signing'
$checks = [ordered]@{
    git               = Test-Tool 'git'
    node              = Test-Tool 'node'
    cargo             = Test-Tool 'cargo'
    gh                = Test-Tool 'gh'
    ANDROID_HOME      = [bool]$env:ANDROID_HOME
    'windows-key'     = Test-Path (Join-Path $keysDir 'windows-updater.key')
    'android-keystore'= Test-Path (Join-Path $keysDir 'android-release.p12')
}

Write-Host "`nRequisitos locales:" -ForegroundColor Cyan
foreach ($k in $checks.Keys) {
    $ok = $checks[$k]
    $mark = if ($ok) { '[OK]' } else { '[FALTA]' }
    $color = if ($ok) { 'Green' } else { 'Yellow' }
    Write-Host "  $mark $k" -ForegroundColor $color
}

$dirty = git status --porcelain
Write-Host "`nEstado Git:" -ForegroundColor Cyan
if ($dirty) {
    $count = @($dirty).Count
    Write-Host "  $count archivos con cambios sin commit."
} else {
    Write-Host "  Arbol limpio." -ForegroundColor Green
}

if ($CheckOnly) {
    exit 0
}

if ($Bump -and $Version) {
    throw 'Usa -Bump o -Version, no ambos.'
}

if ($Bump -or $Version) {
    $arg = if ($Version) { $Version } else { $Bump }
    Write-Host "`nActualizando versiones a ($arg)..." -ForegroundColor Cyan
    & node scripts/bump-version.mjs $arg
    if ($LASTEXITCODE) { throw 'No se pudo actualizar la version.' }
    $v = Get-CurrentVersions
} else {
    Write-Host "`nConfigurando origenes de release..." -ForegroundColor Cyan
    & node scripts/configure-releases.mjs
    if ($LASTEXITCODE) { throw 'No se pudo ejecutar configure-releases.mjs.' }
}

if (-not $SkipBuild) {
    Write-Host "`n[1/3] Compilando web y Windows (Tauri)..." -ForegroundColor Cyan
    & npm run build:desktop
    if ($LASTEXITCODE) { throw 'Fallo la compilacion de Windows.' }

    if (-not $env:ANDROID_HOME) {
        throw 'Falta ANDROID_HOME para compilar el APK de Android.'
    }
    Write-Host "`n[2/3] Sincronizando y compilando Android..." -ForegroundColor Cyan
    & npm run sync --workspace=@laifos/mobile
    if ($LASTEXITCODE) { throw 'Fallo la sincronizacion de Android.' }
    Push-Location 'apps/mobile/android'
    try {
        & .\gradlew.bat assembleRelease
        if ($LASTEXITCODE) { throw 'Fallo la compilacion de Android.' }
    } finally {
        Pop-Location
    }
}

Write-Host "`n[3/3] Empaquetando y firmando release v$($v.Tauri)..." -ForegroundColor Cyan
& powershell -ExecutionPolicy Bypass -File scripts/package-release.ps1
if ($LASTEXITCODE) { throw 'Fallo el empaquetado del release.' }

$stage = ".private/releases/v$($v.Tauri)"
Write-Host "`nListo: $stage" -ForegroundColor Green

if ($Publish) {
    if (-not $Notes) {
        throw 'Para publicar con -Publish necesitas pasar -Notes <archivo.md>.'
    }
    Write-Host "`nPublicando release v$($v.Tauri) en GitHub..." -ForegroundColor Cyan
    & powershell -ExecutionPolicy Bypass -File scripts/publish-release.ps1 -Notes $Notes
    if ($LASTEXITCODE) { throw 'Fallo la publicacion en GitHub.' }
    Write-Host "Release v$($v.Tauri) publicado." -ForegroundColor Green
} else {
    Write-Host "Siguiente paso cuando hagas commit y push a main:" -ForegroundColor Cyan
    Write-Host "  npm run release:publish -- -Notes <archivo-de-notas.md>"
}
