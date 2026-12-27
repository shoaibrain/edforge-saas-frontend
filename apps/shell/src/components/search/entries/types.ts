/**
 * What search holds in the browser: the places, settings and things to do of
 * each module. Records (students, staff, invoices) come from the server.
 */
import type { LucideIcon } from 'lucide-react'
import type { V2Role } from '../../../config/nav-v2'
import type { NavItem, SidebarModule } from '../../../config/sidebar-modules'

/** The kinds drawn from records, named after the Ed-Fi entity where there is one. */
export type RecordKind = 'student' | 'contact' | 'staff' | 'section' | 'invoice'
/** Things to do, Go to, Settings. */
type EntryKind = 'action' | 'page' | 'setting'

/** One row of search, whatever it came from. */
export interface SearchHit {
  /** Unique across kinds: `page:students`, `student:<id>`. */
  key: string
  kind: RecordKind | EntryKind
  title: string
  /** One plain line under the title. Codes come last on it. */
  detail?: string
  tone?: 'warning'
  href: string
  icon?: LucideIcon
  person?: { picture?: string }
  /** The picked row opens in place with this sentence and its next step. */
  say?: string
  next?: { label: string; href: string }
  /** Other words that find it. Never shown. */
  words?: readonly string[]
}

type Gate = Pick<NavItem, 'permission' | 'tenantRoles' | 'visibleTo' | 'requiresActiveSchool' | 'requiresSchoolFeature' | 'requiresAcadFlag' | 'requiresAnySwitch'>

/** What a module registers. Every text is an i18n key, resolved in the person's language. */
export interface EntryDef extends Gate {
  id: string
  /** A page here is one the sidebar and the dock don't draw; drawn places come from the frame. */
  kind: 'action' | 'setting' | 'page'
  title: string
  /** The page a setting sits on: "Settings › Security". A thing to do names its module by itself. */
  under?: string
  icon: LucideIcon
  href: string
  words?: string
  say?: string
  next?: string
  roles?: readonly V2Role[]
  /** Everyone has their own of it under their account, so nobody is told it belongs to the admin. */
  personal?: true
  /** The roles this is a usual job of, and its place among their three (1 is first). */
  usual?: Partial<Record<V2Role, 1 | 2 | 3>>
}

/** A list search can start in: on its page the field carries "In invoices" and that list answers first. */
export interface ListScope {
  source: RecordKind
  path: string
  label: string
}

export interface SearchModule {
  id: SidebarModule
  lists?: readonly ListScope[]
  entries?: readonly EntryDef[]
}
