/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  /** "true" offers charge adjustments; pair with the server's FINANCE_CHARGE_ADJUSTMENTS_ENABLED. */
  readonly PUBLIC_FINANCE_CHARGE_ADJUSTMENTS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

