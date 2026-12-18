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
 * - `hash`: the section of the target page to land on (a School profile group).
 * - `$name` segments in `from` match any one segment and fill the same
 *   `$name` in `to` (a classroom id). A last bare `$` matches the rest of
 *   the path, none included (a deleted area).
 */

export interface LegacyRedirect {
  from: string
  to: string
  when?: Readonly<Record<string, string>>
  search?: Readonly<Record<string, string>>
  hash?: string
  keepSearch?: boolean
}

// Roles and Activity are tabs of Users & access (#1160); their own URLs only redirect there.
const ROLES = { to: '/settings/organization/access', search: { tab: 'roles' } } as const
const ACTIVITY = { to: '/settings/organization/access', search: { tab: 'activity' } } as const

/** Old `/settings?tab=<name>` links (the menu used `?tab=account`): the page that replaced the tab. */
const SETTINGS_TABS: Readonly<Record<string, string | { to: string; search: Readonly<Record<string, string>> }>> = {
  account: '/settings/account',
  profile: '/settings/account',
  preferences: '/settings/preferences',
  notifications: '/settings/preferences',
  security: '/settings/security',
  workspace: '/settings/workspace',
  organization: '/settings/organization',
  access: '/settings/organization/access',
  users: '/settings/organization/access',
  people: '/settings/organization/access',
  roles: ROLES,
  rbac: ROLES,
  audit: ACTIVITY,
  activity: ACTIVITY,
}

export const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  // /settings?tab=… (other params go along; the target page drops what it doesn't read)
  ...Object.entries(SETTINGS_TABS).map(([tab, target]) => ({
    from: '/settings',
    when: { tab },
    ...(typeof target === 'string' ? { to: target } : target),
    keepSearch: true,
  })),
  { from: '/settings', when: { tab: 'branding' }, to: '/settings/school', hash: 'identity' },

  // One School profile (C-04, C-12, D-3): About, Attendance and Branding are its groups.
  { from: '/settings/school/about', to: '/settings/school', hash: 'identity' },
  { from: '/settings/school/attendance', to: '/settings/school', hash: 'attendance' },
  { from: '/settings/branding', to: '/settings/school', hash: 'identity' },

  // Old Settings URLs, keeping the query: access and roles are back under Settings › Organization (S2-14), roles as a tab of access; grades and rooms are in Academics (#711 PR-5).
  { from: '/settings/access', to: '/settings/organization/access', keepSearch: true },
  { from: '/settings/roles', ...ROLES, keepSearch: true },
  { from: '/settings/school/grades', to: '/academics/setup/classes', keepSearch: true },

  // Users & access and Roles & permissions moved to Settings › Organization (S2-14, R4-2), keeping the query (?tab=assignments…).
  { from: '/people/access', to: '/settings/organization/access', keepSearch: true },
  { from: '/people/roles', ...ROLES, keepSearch: true },
  { from: '/settings/school/rooms', to: '/academics/setup/rooms', keepSearch: true },

  // The old setup URLs fold into the four steps (SET-C1, D-2).
  { from: '/academics/setup/grades', to: '/academics/setup/classes', keepSearch: true },
  { from: '/academics/setup/periods', to: '/academics/setup/day', keepSearch: true },

  // The old school year planner is deleted (S5-10, W1-F4): its steps land on the School year planner's panels, the school day on the School day page.
  { from: '/settings/school/year', when: { step: 'day' }, to: '/academics/setup/day' },
  { from: '/settings/school/year', when: { step: 'terms' }, to: '/academics/setup/year', search: { panel: 'terms' } },
  { from: '/settings/school/year', when: { step: 'holidays' }, to: '/academics/setup/year', search: { panel: 'holidays' } },
  { from: '/settings/school/year', to: '/academics/setup/year' },

  // Settings pages folded into Preferences.
  { from: '/settings/notifications', to: '/settings/preferences' },
  { from: '/settings/general', to: '/settings/preferences' },

  // The old Roles & permissions URL: its Assignments tab is gone (D1); people's roles live in Users & access.
  { from: '/settings/security-policies', when: { tab: 'assignments' }, to: '/settings/organization/access' },
  { from: '/settings/security-policies', ...ROLES },

  // The old "School profile" link: the header's school overview.
  { from: '/settings/organization/schools', to: '/settings/school' },

  // Adding a person starts with a student.
  { from: '/people/new', to: '/academics/students/new' },

  // Academics (S2-02): pages folded into Classrooms, Curriculum and Students.
  { from: '/academics/scheduling', to: '/academics/classrooms' },
  { from: '/academics/scheduling/$sectionId', to: '/academics/classrooms/$sectionId' },
  { from: '/academics/schedules', to: '/academics/classrooms' },
  { from: '/academics/timetables', to: '/academics/classrooms' },
  { from: '/academics/rostering', to: '/academics/classrooms' },
  { from: '/academics/sections/$sectionId/roster', to: '/academics/classrooms/$sectionId', search: { tab: 'people' } },
  { from: '/academics/grades', to: '/academics/classrooms', search: { tab: 'gradebook' } },
  { from: '/academics/gradebooks', to: '/academics/classrooms', search: { tab: 'gradebook' } },
  { from: '/academics/assessments', to: '/academics/classrooms', search: { tab: 'gradebook' } },
  { from: '/academics/attendance', to: '/academics/classrooms', search: { tab: 'attendance' } },
  { from: '/academics/attendance/dashboard', to: '/academics/classrooms', search: { tab: 'attendance' } },
  { from: '/academics/grade-levels', to: '/academics/curriculum', search: { tab: 'grade-levels' } },
  { from: '/academics/courses', to: '/academics/curriculum', search: { tab: 'courses' } },
  { from: '/academics/standards', to: '/academics/curriculum', search: { tab: 'standards' } },
  // Kept so the path does not fall through to /students/$studentId.
  { from: '/academics/students/profiles', to: '/academics/students' },
  // The old register import moved into Import students.
  { from: '/academics/students/import/iemis', to: '/academics/students/import' },
  // The Teachers page is deleted (S2-06, Q3): Staff, filtered to teachers.
  { from: '/academics/teachers', to: '/people/staff', search: { job: 'teacher' } },
  // The A–F/GPA report card is deleted (S2-07, Q4): Students.
  { from: '/academics/classrooms/report-card', to: '/academics/students' },
  // The old official-returns page moved into Students › Reports.
  { from: '/academics/reports/government', to: '/academics/students/reports' },
  // The school calendar is a shell page every module links to (S2-11, W1-C2).
  { from: '/academics/calendar', to: '/calendar' },

  // Finance (S2-03): the /billing prefix is flattened and the dashboard is the overview.
  { from: '/finance/dashboard', to: '/finance' },
  { from: '/finance/billing', to: '/finance/invoices' },
  { from: '/finance/billing/invoices', to: '/finance/invoices' },
  { from: '/finance/billing/payments', to: '/finance/payments' },
  { from: '/finance/billing/accounts', to: '/finance/accounts' },
  // The old Bulk Generate page is the Batch tab of Generate invoices.
  { from: '/finance/invoices/bulk-generate', to: '/finance/invoices/generate', search: { mode: 'batch' } },
  // Fee setup is one page (F-9): discount rules and payment gateways are its Discounts and Ways to pay.
  { from: '/finance/configuration/discount-rules', to: '/finance/configuration/fee-structures', search: { tab: 'discounts' } },
  { from: '/finance/configuration/payment-gateways', to: '/finance/configuration/fee-structures', search: { tab: 'methods' } },

  // The analytics app is deleted (S2-05, D5): anything under /analytics is Today.
  { from: '/analytics/$', to: '/home' },
]

/** The `$name` values of `pathname` against `pattern`, or null when it does not match. */
function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const want = pattern.split('/')
  const got = pathname.split('/')
  const params: Record<string, string> = {}
  if (want[want.length - 1] === '$') {
    // A splat: the fixed part must match, the rest is anything (or nothing).
    const head = want.slice(0, -1)
    if (got.length < head.length || matchPath(head.join('/') || '/', got.slice(0, head.length).join('/') || '/') === null) return null
    params._splat = got.slice(head.length).join('/')
    return params
  }
  if (want.length !== got.length) return null
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!
    const g = got[i]!
    if (w.startsWith('$')) {
      if (!g) return null
      params[w.slice(1)] = g
    } else if (w !== g) return null
  }
  return params
}

export interface LegacyTarget {
  to: string
  search: Record<string, unknown>
  hash?: string
}

/** Where `pathname` with `search` lands, or null when no entry applies. */
export function legacyTarget(pathname: string, search: Readonly<Record<string, unknown>> = {}): LegacyTarget | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  for (const entry of LEGACY_REDIRECTS) {
    const params = matchPath(entry.from, path)
    if (!params) continue
    if (entry.when && !Object.entries(entry.when).every(([k, v]) => search[k] === v)) continue
    const kept = entry.keepSearch
      ? Object.fromEntries(Object.entries(search).filter(([k]) => !(entry.when && k in entry.when)))
      : {}
    const to = entry.to.replace(/\$([A-Za-z_]\w*)/g, (m, name: string) => params[name] ?? m)
    return { to, search: { ...kept, ...entry.search }, ...(entry.hash ? { hash: entry.hash } : {}) }
  }
  return null
}

/** Each `from` once, in table order: one redirect route per path. */
export function legacyPaths(): string[] {
  return [...new Set(LEGACY_REDIRECTS.map((e) => e.from))]
}
