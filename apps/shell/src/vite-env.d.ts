/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}


/** Build timestamp appended to remoteEntry.js URLs (set in rsbuild.config.ts). */
declare const __MF_REMOTE_VERSION__: string
