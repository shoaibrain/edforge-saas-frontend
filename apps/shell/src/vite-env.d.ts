/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly VITE_API_URL?: string
  /** "true" shows the Notifications card in Preferences; off until email and SMS delivery exist (D4, BA6). */
  readonly PUBLIC_SETTINGS_NOTIFICATIONS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}


/** Build timestamp appended to remoteEntry.js URLs (set in rsbuild.config.ts). */
declare const __MF_REMOTE_VERSION__: string
