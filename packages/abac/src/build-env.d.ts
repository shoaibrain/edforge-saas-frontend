interface ImportMetaEnv {
  readonly PROD?: boolean
  readonly PUBLIC_INTERNAL_TENANT_HASHES?: string
  readonly PUBLIC_SAMPLE_PARTS?: string
  readonly VITE_COGNITO_USER_POOL_ID?: string
  readonly VITE_FINANCE_UI_FLAG_OVERRIDES?: string
  readonly VITE_ACAD_UI_FLAG_OVERRIDES?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
