/** Rspack's `import.meta.webpackContext`: the golden pages and the v2 place pages find their files with it. */
interface WebpackContextOptions {
  recursive: boolean
  regExp: RegExp
}

interface LazyWebpackContext {
  keys(): string[]
  (id: string): Promise<{ default: import('react').ComponentType }>
}

interface SyncWebpackContext {
  keys(): string[]
  (id: string): unknown
}

interface ImportMeta {
  webpackContext?: {
    (dir: string, options: WebpackContextOptions & { mode: 'lazy' }): LazyWebpackContext
    (dir: string, options: WebpackContextOptions & { mode?: 'sync' }): SyncWebpackContext
  }
}
