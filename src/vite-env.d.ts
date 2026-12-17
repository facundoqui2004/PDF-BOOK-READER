/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VGOOGLE_CLIENT_ID?: string;
  readonly VGOOGLE_API_KEY?: string;
  readonly VGOOGLE_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
