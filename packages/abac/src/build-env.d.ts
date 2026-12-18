interface ImportMetaEnv {
  readonly PROD?: boolean
  readonly VITE_INTERNAL_TENANT_IDS?: string
  readonly VITE_FINANCE_UI_FLAG_OVERRIDES?: string
  readonly VITE_ACAD_UI_FLAG_OVERRIDES?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
