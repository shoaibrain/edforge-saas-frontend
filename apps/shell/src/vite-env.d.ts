/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly VITE_API_URL?: string
  readonly VITE_COGNITO_DOMAIN?: string
  /** "true" shows the Notifications card in Preferences; off until email and SMS delivery exist (D4, BA6). */
  readonly PUBLIC_SETTINGS_NOTIFICATIONS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
