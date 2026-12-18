import { remoteForPath } from '../lib/tab-bar'
import { preloadAppModule } from '../lib/app-modules'

/** Pressing a dock place fetches that module's remote (idle preloading is off on phones, #711 §9). */
export function preloadFor(href: string): void {
  const remote = remoteForPath(href)
  if (remote) preloadAppModule(remote)
}
