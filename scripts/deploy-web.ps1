# Fast signed Web OTA deploy (~25s): builds apps/web/dist, signs LaifOS-Web.zip for both
# Windows (Minisign) and Android (RSA-SHA256 from android-release.p12), and uploads to the
# rolling `web-ota` GitHub Release without touching native .exe/.apk or git GPG signing.
param(
    [switch]$SkipBuild,
    [string]$MinNative
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$desktop = Get-Content 'apps/desktop/src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
$minNativeVer = if ($MinNative) { $MinNative } else { $desktop.version }
if ([version]$minNativeVer -gt [version]$desktop.version) { throw "MinNative exceeds the current shell version." }
if ($minNativeVer -notmatch '^\d+\.\d+\.\d+$') {
    throw "Invalid MinNative version: $minNativeVer"
}

$base = (Get-Content 'apps/desktop/src-tauri/.release-origin' -Raw).Trim()
if ($base -notmatch '^https://github\.com/[\w.-]+/[\w.-]+/releases$') {
    throw 'Missing or invalid .release-origin. Run npm run configure:releases first.'
}

if (-not $SkipBuild) {
    Write-Host "[1/3] Compilando web (@laifos/web)..." -ForegroundColor Cyan
    & npm run build --workspace=@laifos/web
    if ($LASTEXITCODE) { throw 'Fallo la compilacion web.' }
}

$stage = New-Item -ItemType Directory -Path '.private/web-ota' -Force
$zip = Join-Path $stage.FullName 'LaifOS-Web.zip'
$sigFile = "$zip.sig"
if (Test-Path $zip) { Remove-Item $zip -Force }
if (Test-Path $sigFile) { Remove-Item $sigFile -Force }

Write-Host "[2/3] Empaquetando y firmando bundle web..." -ForegroundColor Cyan
if (!(Test-Path 'apps/web/dist/index.html' -PathType Leaf)) { throw 'Missing web entry point.' }
$size = (Get-ChildItem 'apps/web/dist' -Recurse -File | Measure-Object Length -Sum).Sum
if ($size -gt 50MB) { throw 'Unpacked bundle exceeds the OTA limit.' }
Compress-Archive -Path 'apps/web/dist/*' -DestinationPath $zip -Force

if ((Get-Item $zip).Length -gt 25MB) { throw 'Compressed bundle exceeds the OTA limit.' }
$keys = Join-Path $env:LOCALAPPDATA 'LaifOS\Signing'
$windowsKey = Join-Path $keys 'windows-updater.key'
$androidP12 = Join-Path $keys 'android-release.p12'
if ((Get-Content "$windowsKey.pub" -Raw).Trim() -ne $desktop.plugins.updater.pubkey) {
    throw 'Unexpected Windows signing key.'
}

function Read-SigningPassword([string]$Path) {
    $protected = Get-Content $Path | ConvertTo-SecureString
    return [Net.NetworkCredential]::new('', $protected).Password
}

$androidSig = $null
try {
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Read-SigningPassword "$windowsKey.dpapi"
    & node_modules/.bin/tauri.cmd signer sign -f $windowsKey $zip | Out-Null
    if ($LASTEXITCODE) { throw 'Windows Minisign signing failed.' }

    $androidPass = Read-SigningPassword "$keys/android-release.dpapi"
    $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($androidP12, $androidPass)
    try {
        $rsa = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
        if (-not $rsa) { throw 'Could not open RSA private key from android-release.p12.' }
        $zipBytes = [IO.File]::ReadAllBytes($zip)
        $sigBytes = $rsa.SignData(
            $zipBytes,
            [System.Security.Cryptography.HashAlgorithmName]::SHA256,
            [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
        )
        $androidSig = [Convert]::ToBase64String($sigBytes)
    } finally {
        $cert.Dispose()
    }
} finally {
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
}

$nowUtc = [DateTime]::UtcNow
$webVersion = 'web-' + $nowUtc.ToString('yyyyMMddHHmmss')
$sha256 = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
$manifest = [ordered]@{
    version     = $webVersion
    min_native  = $minNativeVer
    max_native  = $desktop.version
    sha256      = $sha256
    signature   = (Get-Content $sigFile -Raw).Trim()
    android_sig = $androidSig
    url         = "$base/download/web-ota/LaifOS-Web.zip"
    pub_date    = $nowUtc.ToString('yyyy-MM-ddTHH:mm:ssZ')
}
$manifestPath = Join-Path $stage.FullName 'web-latest.json'
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))

Write-Host "[3/4] Publicando $webVersion en release rolling 'web-ota'..." -ForegroundColor Cyan
$exists = $true
$prevErr = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
& gh release view web-ota --json tagName 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { $exists = $false }
$ErrorActionPreference = $prevErr

if (-not $exists) {
    & gh release create web-ota --prerelease --title 'LaifOS Web OTA' --notes 'Signed web bundle channel for fast Windows and Android updates.' $zip $sigFile $manifestPath
    if ($LASTEXITCODE) { throw 'No se pudo crear el release web-ota.' }
} else {
    & gh release upload web-ota $zip $sigFile --clobber
    if ($LASTEXITCODE) { throw 'No se pudo subir el paquete.' }
    & gh release upload web-ota $manifestPath --clobber
    if ($LASTEXITCODE) { throw 'No se pudo subir el bundle web-ota.' }
}

Write-Host "[4/4] Desplegando PWA en Cloudflare Pages..." -ForegroundColor Cyan
$prevAccount = $env:CLOUDFLARE_ACCOUNT_ID
if (-not $env:CLOUDFLARE_ACCOUNT_ID -and (Test-Path '.private/cloudflare-account-id')) {
    $env:CLOUDFLARE_ACCOUNT_ID = (Get-Content '.private/cloudflare-account-id' -Raw).Trim()
}
try {
    & npx wrangler pages deploy apps/web/dist --project-name=laifos --branch=main --commit-dirty=true
    if ($LASTEXITCODE) { throw 'No se pudo desplegar en Cloudflare Pages.' }
} finally {
    if ($null -eq $prevAccount) {
        Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue
    } else {
        $env:CLOUDFLARE_ACCOUNT_ID = $prevAccount
    }
}

Write-Host "Listo: $webVersion publicado en web-ota y Cloudflare Pages (min_native=$minNativeVer, sha256=$($sha256.Substring(0, 12))...)." -ForegroundColor Green
