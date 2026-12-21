/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DROPBOX_CLIENT_ID?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_GOOGLE_OAUTH_SERVER_URL?: string;
  readonly VITE_SYNC_SERVER_URL?: string;
}
