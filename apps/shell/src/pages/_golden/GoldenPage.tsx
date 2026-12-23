/**
 * Golden pages (S1): one per layout kit, at `/dev/golden/<name>`, each the
 * page the design gate calibrates its layout on. A lane adds
 * `pages/_golden/<name>/index.tsx` (a default-exported component) and the
 * route finds it by itself, so no lane edits the router. Development builds
 * only, like the other /dev pages; the G-3 route check exempts /dev.
 */
import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { useParams } from '@tanstack/react-router'
import { NotFound } from '../../components/layout/NotFound'

type Loader = () => Promise<{ default: ComponentType }>

interface ContextModule {
  keys(): string[]
  (id: string): Promise<{ default: ComponentType }>
}

declare global {
  interface ImportMeta {
    webpackContext?: (dir: string, options: { recursive: boolean; regExp: RegExp; mode: 'lazy' }) => ContextModule
  }
}

/** `./paper/index.tsx` -> `paper`. */
function nameOf(key: string): string | null {
  return /^\.\/([a-z0-9-]+)\/index\.tsx$/.exec(key)?.[1] ?? null
}

function bundlerLoaders(): Record<string, Loader> {
  // Rspack reads this call at build time; Vitest has no such call and finds none. A typeof
  // guard won't do: Rspack folds `typeof import.meta.webpackContext` to a constant.
  if (import.meta.env.MODE === 'test') return {}
  const context = import.meta.webpackContext!('./', { recursive: true, regExp: /^\.\/[a-z0-9-]+\/index\.tsx$/, mode: 'lazy' })
  return Object.fromEntries(
    context
      .keys()
      .map((key) => [nameOf(key), () => context(key)] as const)
      .filter((entry): entry is readonly [string, Loader] => entry[0] !== null),
  )
}

const LOADERS = bundlerLoaders()
const pages = new Map<string, LazyExoticComponent<ComponentType>>()

/** The golden page names this build carries, for tests and the gate's map. */
export function goldenNames(loaders: Record<string, Loader> = LOADERS): string[] {
  return Object.keys(loaders).sort()
}

export function goldenPage(name: string, loaders: Record<string, Loader> = LOADERS): LazyExoticComponent<ComponentType> | null {
  const load = loaders[name]
  if (!load) return null
  let page = pages.get(name)
  if (!page) {
    page = lazy(load)
    pages.set(name, page)
  }
  return page
}

export default function GoldenPage() {
  const { name } = useParams({ strict: false }) as { name?: string }
  const Page = name ? goldenPage(name) : null
  if (!Page) return <NotFound />
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  )
}
