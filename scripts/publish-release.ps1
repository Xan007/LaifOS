# Publish a complete, already tested set of installers. Only explicit assets leave the checkout.
param([Parameter(Mandatory)][string]$Notes)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$version = (Get-Content apps/desktop/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
$tag = "v$version"
$stage = ".private/releases/$tag"
$manifest = Get-Content "$stage/latest.json" -Raw | ConvertFrom-Json
if ($manifest.version -ne $version -or $manifest.android.version -ne $version) { throw 'Version mismatch.' }
if ((git status --porcelain) -or (git branch --show-current) -ne 'main') { throw 'Publish from a clean main.' }
$head = git rev-parse HEAD
if (!$head -or (git rev-parse origin/main) -ne $head) { throw 'Push the verified commit first.' }
$files = @('LaifOS-Android.apk','LaifOS-Windows-x64.exe','LaifOS-Windows-x64.exe.sig','LaifOS-Web.zip','latest.json','SHA256SUMS.txt')
$assets = $files | ForEach-Object { (Resolve-Path "$stage/$_").Path }
$checks = Get-Content "$stage/SHA256SUMS.txt"
foreach ($file in $files[0..4]) {
    $hash = (Get-FileHash "$stage/$file").Hash.ToLowerInvariant()
    if ($checks -notcontains "$hash  $file") { throw "Digest mismatch for $file" }
}
if (!(Test-Path -LiteralPath $Notes -PathType Leaf)) { throw 'Missing release notes.' }
$repo = gh repo view --json nameWithOwner --jq .nameWithOwner
if (!$repo -or "https://github.com/$repo/releases" -ne (Get-Content apps/desktop/src-tauri/.release-origin -Raw).Trim()) {
    throw 'Unexpected repository.'
}
git tag -a $tag $head -m "Release LaifOS $version"
if ($LASTEXITCODE) { throw 'Tag already exists or could not be created.' }
git push origin "refs/tags/$tag"
if ($LASTEXITCODE) { throw 'Tag push failed.' }
gh release create $tag --verify-tag --draft --title "LaifOS $version" --notes-file $Notes @assets
if ($LASTEXITCODE) { throw 'Release upload failed.' }
$release = gh release view $tag --json assets,isDraft | ConvertFrom-Json
if (!$release.isDraft -or $release.assets.Count -ne $files.Count) { throw 'Incomplete release.' }
foreach ($file in $files) {
    $asset = $release.assets | Where-Object name -eq $file
    if ($asset.state -ne 'uploaded' -or $asset.digest -ne ('sha256:' + (Get-FileHash "$stage/$file").Hash)) {
        throw "Unexpected remote asset $file"
    }
}
gh release edit $tag --draft=false --latest
if ($LASTEXITCODE) { throw 'Could not activate the release.' }
