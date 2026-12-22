import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJsonWithOriginalStyle(path, updater) {
  const raw = readFileSync(path, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const data = JSON.parse(raw);
  updater(data);
  const trailing = raw.endsWith('\n') ? eol : '';
  writeFileSync(path, JSON.stringify(data, null, 2).replace(/\n/g, eol) + trailing, 'utf8');
}

function compareSemver(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function computeNextVersion(current, arg) {
  if (!arg || arg === 'patch' || arg === 'minor' || arg === 'major') {
    const [maj, min, pat] = current.split('.').map(Number);
    const kind = arg || 'patch';
    if (kind === 'major') return `${maj + 1}.0.0`;
    if (kind === 'minor') return `${maj}.${min + 1}.0`;
    return `${maj}.${min}.${pat + 1}`;
  }
  if (!SEMVER_RE.test(arg)) {
    throw new Error(`Invalid version "${arg}". Use patch, minor, major, or X.Y.Z.`);
  }
  return arg;
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const targetArg = args.find((a) => !a.startsWith('--'));

const tauriPath = 'apps/desktop/src-tauri/tauri.conf.json';
const desktopPkgPath = 'apps/desktop/package.json';
const cargoPath = 'apps/desktop/src-tauri/Cargo.toml';
const gradlePath = 'apps/mobile/android/app/build.gradle';

const currentVersion = readJson(tauriPath).version;
if (!SEMVER_RE.test(currentVersion)) {
  throw new Error(`Current version "${currentVersion}" in ${tauriPath} is invalid.`);
}

const nextVersion = computeNextVersion(currentVersion, targetArg);
if (compareSemver(nextVersion, currentVersion) <= 0) {
  throw new Error(`Next version (${nextVersion}) must be greater than current version (${currentVersion}).`);
}

const gradleRaw = readFileSync(gradlePath, 'utf8');
const codeMatch = gradleRaw.match(/(versionCode\s+)(\d+)/);
const nameMatch = gradleRaw.match(/(versionName\s+)"\d+\.\d+\.\d+"/);
if (!codeMatch || !nameMatch) {
  throw new Error(`Could not locate versionCode/versionName in ${gradlePath}.`);
}
const currentCode = Number(codeMatch[2]);
const nextCode = currentCode + 1;

const cargoRaw = readFileSync(cargoPath, 'utf8');
const cargoMatch = cargoRaw.match(/(\[package\][\s\S]*?^version\s*=\s*")\d+\.\d+\.\d+(")/m);
if (!cargoMatch) {
  throw new Error(`Could not locate [package] version in ${cargoPath}.`);
}

console.log(`LaifOS version: ${currentVersion} -> ${nextVersion} (Android versionCode: ${currentCode} -> ${nextCode})`);

if (dryRun) {
  console.log('Dry run: no files were modified.');
  process.exit(0);
}

writeJsonWithOriginalStyle(tauriPath, (d) => { d.version = nextVersion; });
writeJsonWithOriginalStyle(desktopPkgPath, (d) => { d.version = nextVersion; });

const nextCargo = cargoRaw.replace(
  /(\[package\][\s\S]*?^version\s*=\s*")\d+\.\d+\.\d+(")/m,
  `$1${nextVersion}$2`,
);
writeFileSync(cargoPath, nextCargo, 'utf8');

const nextGradle = gradleRaw
  .replace(/(versionCode\s+)\d+/, `$1${nextCode}`)
  .replace(/(versionName\s+)"\d+\.\d+\.\d+"/, `$1"${nextVersion}"`);
writeFileSync(gradlePath, nextGradle, 'utf8');

execFileSync(process.execPath, ['scripts/configure-releases.mjs'], { stdio: 'inherit' });
console.log(`Updated release files to v${nextVersion} (versionCode ${nextCode}).`);
