import type { ComponentType } from 'react'

type AppModule = { default: ComponentType }

const LOADERS = {
  academics: () => import('@edforge/academics/module'),
  people: () => import('@edforge/people/module'),
  finance: () => import('@edforge/finance/module'),
} satisfies Record<string, () => Promise<AppModule>>

export type AppModuleName = keyof typeof LOADERS

export function loadAppModule(name: AppModuleName): Promise<AppModule> {
  return LOADERS[name]()
}

const preloaded = new Set<AppModuleName>()

/** One module's chunks, fetched when its tab is pressed (once per session). */
export function preloadAppModule(name: AppModuleName): void {
  if (preloaded.has(name)) return
  preloaded.add(name)
  void LOADERS[name]().catch((error: unknown) => {
    preloaded.delete(name)
    console.warn('[modules] Preload failed', name, error)
  })
}

export function preloadAppModules(): void {
  for (const name of Object.keys(LOADERS) as AppModuleName[]) preloadAppModule(name)
}

interface NetworkInformationLike {
  saveData?: boolean
  effectiveType?: string
}

/**
 * Idle-preloading every module costs a phone on a slow link bandwidth it may
 * never use (#711 §9). Skip it on phones, with Data Saver on, or on 3G and
 * slower; those users fetch a module when they press its tab instead.
 */
export function shouldPreloadOnIdle(isPhone: boolean, connection?: NetworkInformationLike): boolean {
  if (isPhone) return false
  if (connection?.saveData) return false
  return !['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')
}
