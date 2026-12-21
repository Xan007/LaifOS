import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
const repo = remote.replace(/\.git$/, '').match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+)$/);
if (!repo) throw new Error('Expected a GitHub origin without embedded credentials.');
const { version } = JSON.parse(readFileSync('apps/desktop/src-tauri/tauri.conf.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release version.');
const base = 'https://github.com/' + repo[1] + '/releases';
writeFileSync('apps/desktop/src-tauri/.release-origin', base + '\n');
writeFileSync('apps/mobile/android/.release-origin', base + '\n');
const android = readFileSync('apps/mobile/android/app/build.gradle', 'utf8')
  .match(/versionName\s+"(\d+\.\d+\.\d+)"/)?.[1];
if (!android) throw new Error('Invalid Android version.');
const assets = base + '/download/v' + version;
const file = 'apps/web/.env.production.local';
const values = {
  VITE_RELEASE_VERSION: version,
  VITE_RELEASES_PAGE_URL: base,
  VITE_DOWNLOAD_WINDOWS_URL: assets + '/LaifOS-Windows-x64.exe',
  VITE_DOWNLOAD_ANDROID_URL: base + '/download/v' + android + '/LaifOS-Android.apk',
};
const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : [];
const kept = lines.filter(line => !Object.hasOwn(values, line.split('=')[0].trim()));
while (kept.at(-1) === '') kept.pop();
writeFileSync(file, [...kept, ...Object.entries(values).map(([k, v]) => k + '=' + v)].join('\n') + '\n');
