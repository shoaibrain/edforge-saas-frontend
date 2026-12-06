/**
 * Every old URL the shell still answers, and where it lands (S2-01). One
 * table: the router builds a redirect route per `from`, the route inventory
 * marks each as a redirect, and the e2e smoke `legacy-urls.spec.ts` visits
 * every entry on the built output. Plain data with no imports, so the e2e
 * suite can read it too.
 *
 * - `when`: the entry applies only when the query has these values (the old
 *   `/settings?tab=` links). Entries for one `from` are tried in order; the
 *   first that matches wins.
 * - `keepSearch`: the rest of the query goes along (a filter, an open
 *   person); `when` keys are dropped. Otherwise the query is dropped.
 * - `search`: query the target always gets.
 */

export interface LegacyRedirect {
  from: string
  to: string
  when?: Readonly<Record<string, string>>
  search?: Readonly<Record<string, string>>
  keepSearch?: boolean
}

/** Old `/settings?tab=<name>` links (the menu used `?tab=account`): the page that replaced the tab. */
const SETTINGS_TABS: Readonly<Record<string, string>> = {
  account: '/settings/account',
  profile: '/settings/account',
  preferences: '/settings/preferences',
  notifications: '/settings/preferences',
  security: '/settings/security',
  workspace: '/settings/workspace',
  organization: '/settings/organization',
  branding: '/settings/branding',
  access: '/people/access',
  users: '/people/access',
  people: '/people/access',
  roles: '/people/roles',
  rbac: '/people/roles',
  audit: '/settings/audit',
  activity: '/settings/audit',
}

export const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  // /settings?tab=… (other params go along; the target page drops what it doesn't read)
  ...Object.entries(SETTINGS_TABS).map(([tab, to]) => ({ from: '/settings', when: { tab }, to, keepSearch: true })),

  // Pages that moved out of Settings into their modules (#711 PR-5), keeping the query.
  { from: '/settings/access', to: '/people/access', keepSearch: true },
  { from: '/settings/roles', to: '/people/roles', keepSearch: true },
  { from: '/settings/school/grades', to: '/academics/setup/grades', keepSearch: true },
  { from: '/settings/school/rooms', to: '/academics/setup/rooms', keepSearch: true },

  // Settings pages folded into Preferences.
  { from: '/settings/notifications', to: '/settings/preferences' },
  { from: '/settings/general', to: '/settings/preferences' },

  // The old Roles & permissions URL: its Assignments tab is gone (D1); people's roles live in Users & access.
  { from: '/settings/security-policies', when: { tab: 'assignments' }, to: '/people/access' },
  { from: '/settings/security-policies', to: '/people/roles' },

  // The old "School profile" link: the header's school overview.
  { from: '/settings/organization/schools', to: '/settings/school' },

  // Adding a person starts with a student.
  { from: '/people/new', to: '/academics/students/new' },
]

export interface LegacyTarget {
  to: string
  search: Record<string, unknown>
}

/** Where `pathname` with `search` lands, or null when no entry applies. */
export function legacyTarget(pathname: string, search: Readonly<Record<string, unknown>> = {}): LegacyTarget | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  for (const entry of LEGACY_REDIRECTS) {
    if (entry.from !== path) continue
    if (entry.when && !Object.entries(entry.when).every(([k, v]) => search[k] === v)) continue
    const kept = entry.keepSearch
      ? Object.fromEntries(Object.entries(search).filter(([k]) => !(entry.when && k in entry.when)))
      : {}
    return { to: entry.to, search: { ...kept, ...entry.search } }
  }
  return null
}

/** Each `from` once, in table order: one redirect route per path. */
export function legacyPaths(): string[] {
  return [...new Set(LEGACY_REDIRECTS.map((e) => e.from))]
}
