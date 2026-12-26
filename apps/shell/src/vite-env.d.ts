/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly VITE_API_URL?: string
  readonly VITE_COGNITO_DOMAIN?: string
  /** "on" in the builds that draw pages still on trial (bundler/uat-build.ts). */
  readonly PUBLIC_UAT_PAGES?: string
  /** 'on' only where the public sign-up pages are switched on (bundler/signup-build.ts). */
  readonly PUBLIC_SIGNUP?: string
  readonly PUBLIC_TERMS_URL?: string
  readonly PUBLIC_SCHOOL_DATA_URL?: string
  readonly VITE_SIGNUP_API_URL?: string
  readonly VITE_TURNSTILE_SITE_KEY?: string
  /** "true" shows the Notifications card in Preferences; off until email and SMS delivery exist (D4, BA6). */
  readonly PUBLIC_SETTINGS_NOTIFICATIONS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
