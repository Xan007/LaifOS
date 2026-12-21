const env = import.meta.env;
function published(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export const releases = {
  version: env.VITE_RELEASE_VERSION?.trim(),
  page: published(env.VITE_RELEASES_PAGE_URL),
  windows: published(env.VITE_DOWNLOAD_WINDOWS_URL),
  android: published(env.VITE_DOWNLOAD_ANDROID_URL),
};
export type NativeTarget = 'windows' | 'android';
