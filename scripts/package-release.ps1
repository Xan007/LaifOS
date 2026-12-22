# Run after building all three targets. Signing material stays outside the checkout.
param([string]$DesktopRoot = (Split-Path $PSScriptRoot -Parent))
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$desktop = Get-Content apps/desktop/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
$version = $desktop.version
$gradle = Get-Content apps/mobile/android/app/build.gradle -Raw
$code = [int]([regex]::Match($gradle, 'versionCode\s+(\d+)').Groups[1].Value)
if (!$code -or $version -notmatch '^\d+\.\d+\.\d+$' -or !$gradle.Contains(('versionName "{0}"' -f $version))) {
    throw 'Align the native versions and increment the Android version code before building.'
}
$base = (Get-Content apps/desktop/src-tauri/.release-origin -Raw).Trim()
if ($base -notmatch '^https://github\.com/[\w.-]+/[\w.-]+/releases$' -or
    $base -ne (Get-Content apps/mobile/android/.release-origin -Raw).Trim()) { throw 'Check the release origin.' }
$stage = New-Item -ItemType Directory -Path ".private/releases/v$version" -Force
$keys = Join-Path $env:LOCALAPPDATA 'LaifOS\Signing'
$windows = Join-Path $keys 'windows-updater.key'
if ((Get-Content "$windows.pub" -Raw).Trim() -ne $desktop.plugins.updater.pubkey) { throw 'Unexpected signing key.' }
$bt = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
$unsigned = Resolve-Path 'apps/mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk'
$apk = Join-Path $stage.FullName 'LaifOS-Android.apk'
$exe = Join-Path $stage.FullName 'LaifOS-Windows-x64.exe'
Copy-Item -LiteralPath "$DesktopRoot/apps/desktop/src-tauri/target/release/bundle/nsis/LaifOS_$($version)_x64-setup.exe" -Destination $exe
function Read-SigningPassword([string]$Path) {
    $protected = Get-Content $Path | ConvertTo-SecureString
    return [Net.NetworkCredential]::new('', $protected).Password
}
try {
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Read-SigningPassword "$windows.dpapi"
    & node_modules/.bin/tauri.cmd signer sign --app-version $version -f $windows $exe | Out-Null
    if ($LASTEXITCODE) { throw 'Updater signing failed.' }
    $env:LAIF_SIGN_PASS = Read-SigningPassword "$keys/android-release.dpapi"
    & "$bt/zipalign.exe" -c -P 16 4 $unsigned
    if ($LASTEXITCODE) { throw 'APK alignment failed.' }
    & "$bt/apksigner.bat" sign --ks "$keys/android-release.p12" --ks-key-alias laifos --ks-pass env:LAIF_SIGN_PASS --out $apk $unsigned
    if ($LASTEXITCODE) { throw 'APK signing failed.' }
} finally {
    Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD, Env:LAIF_SIGN_PASS -ErrorAction SilentlyContinue
}
& "$bt/apksigner.bat" verify $apk
if ($LASTEXITCODE) { throw 'APK verification failed.' }
$info = & "$bt/aapt.exe" dump badging $apk | Select-Object -First 1
if (!$info.Contains("name='app.laifos.vault' versionCode='$code' versionName='$version'")) { throw 'Wrong APK version.' }
$zip = Join-Path $stage.FullName 'LaifOS-Web.zip'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($apk)
try {
    $web = (Resolve-Path 'apps/web/dist').Path
    foreach ($file in Get-ChildItem $web -File -Recurse) {
        $path = $file.FullName.Substring($web.Length).TrimStart('\', '/').Replace('\', '/')
        $stream = $archive.GetEntry("assets/public/$path").Open()
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash $file.FullName).Hash) {
                throw "APK and web assets differ at $path"
            }
        } finally { $stream.Dispose() }
    }
} finally { $archive.Dispose() }
Compress-Archive -Path 'apps/web/dist/*' -DestinationPath $zip -Force
$feed = @{
    version = $version
    pub_date = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{
        'windows-x86_64' = @{
            signature = (Get-Content "$exe.sig" -Raw).Trim()
            url = "$base/download/v$version/LaifOS-Windows-x64.exe"
        }
    }
    android = @{version = $version; code = $code; sha256 = (Get-FileHash $apk).Hash.ToLowerInvariant()}
}
[IO.File]::WriteAllText((Join-Path $stage.FullName 'latest.json'), ($feed | ConvertTo-Json -Depth 6), [Text.UTF8Encoding]::new($false))
@($apk, $exe, "$exe.sig", $zip, "$stage/latest.json") | ForEach-Object {
    (Get-FileHash $_).Hash.ToLowerInvariant() + '  ' + (Split-Path $_ -Leaf)
} | Set-Content "$stage/SHA256SUMS.txt" -Encoding ascii
Write-Output "Release v$version ready in $stage"
