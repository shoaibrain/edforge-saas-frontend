import type { V2Role } from '../../../config/nav-v2'
import type { SidebarModule } from '../../../config/sidebar-modules'
import type { EntryDef, ListScope, SearchModule } from './types'

/** A registered entry, with the module it came from. */
export type Entry = EntryDef & { module: SidebarModule }

export interface SearchRegistry {
  entries: (role: V2Role) => Entry[]
  /** A role's usual jobs, in their order, before anyone checks what this person may do. */
  usual: (role: V2Role) => Entry[]
  /** The school's settings a role may not open. */
  closed: (role: V2Role) => Entry[]
  /** The list a page is; null on any other page, a record under the list included. */
  listAt: (pathname: string) => ListScope | null
}

/** Joins what the modules registered. An id or a list path used twice is a mistake in the code, so it throws. */
export function createSearchRegistry(modules: readonly SearchModule[]): SearchRegistry {
  const all: Entry[] = []
  const lists = new Map<string, ListScope>()
  for (const module of modules) {
    for (const entry of module.entries ?? []) {
      if (all.some((e) => e.id === entry.id)) throw new Error(`Search entry "${entry.id}" is registered twice`)
      all.push({ ...entry, module: module.id })
    }
    for (const list of module.lists ?? []) {
      if (lists.has(list.path)) throw new Error(`Search list "${list.path}" is registered twice`)
      lists.set(list.path, list)
    }
  }
  const entries = (role: V2Role) => all.filter((e) => !e.roles || e.roles.includes(role))
  return {
    entries,
    usual: (role) => entries(role).filter((e) => e.usual?.[role]).sort((a, b) => a.usual![role]! - b.usual![role]!),
    closed: (role) => all.filter((e) => e.kind === 'setting' && !e.personal && e.roles && !e.roles.includes(role)),
    listAt: (pathname) => lists.get(pathname.replace(/\/+$/, '')) ?? null,
  }
}
