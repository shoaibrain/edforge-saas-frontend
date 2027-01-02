/**
 * Breadcrumbs Component
 *
 * Path-aware breadcrumb navigation using TanStack Router's useMatches().
 * Provides visual wayfinding for deep navigation within modules.
 *
 * Features:
 * - Route-aware breadcrumb generation using TanStack Router matches
 * - Support for dynamic route parameters (e.g., $studentId -> actual name)
 * - Automatic path segment to label mapping with fallbacks
 * - Clickable navigation links (except current page)
 * - Responsive design with truncation for long paths
 * - Smooth animations on route changes
 * - Accessible with proper ARIA attributes
 * - i18n localized via @edforge/i18n nav namespace
 * - No trail on a page the sidebar, dock or module places open, and none
 *   starts at Today (the approved frames). Deeper pages name a crumb by the
 *   persona's place: a teacher reads "Classrooms › Grade 7 A", with no module crumb, since they
 *   have no module level. On tablet and desktop the trail replaces the
 *   in-page back link.
 */

import { useAssigned } from '../../config/place-assignments'
import { useEffect, useMemo, useState } from 'react'
import { Link, useMatches, useRouterState } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '../../lib/utils'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { phonePersona, portalPersona } from '../../lib/phone-persona'
import { LEVEL_1, MODULE_PLACES, PORTAL_PLACES, hasModuleLevel, wideNavGroups } from '../../lib/persona-places'
import type { PhonePersona } from '../../lib/phone-persona'
import { isPlacePage, isSettingsSetupPage, placeRouteAt, trailsFromModule, v2FrameOn, v2Role, type V2Role } from '../../config/nav-v2'

// ============================================================================
// ROUTE LABEL FALLBACKS
// Used when no i18n key is found for a segment.
// ============================================================================

const ROUTE_LABELS: Record<string, string> = {
  // Top-level modules
  home: 'Home',
  academics: 'Academics',
  people: 'People',
  settings: 'Settings',
  'student-portal': 'Student Portal',
  'parent-portal': 'Family Portal',

  // Academics sub-routes
  students: 'Students',
  enrollment: 'Enrollment',
  'grade-levels': 'Grade Levels',
  classrooms: 'Classrooms',
  schedules: 'Class Schedules',
  timetables: 'Timetables',
  curriculum: 'Curriculum',
  courses: 'Courses',
  standards: 'Standards',
  gradebooks: 'Gradebooks',
  assessments: 'Assessments',
  exams: 'Exams',
  calendar: 'Academic Calendar',
  attendance: 'My Attendance',

  // Finance sub-routes
  accounting: 'Accounting',
  'general-ledger': 'General Ledger',
  'accounts-payable': 'Accounts Payable',
  'accounts-receivable': 'Accounts Receivable',
  billing: 'Billing',
  'tuition-fees': 'Tuition & Fees',
  'fee-structures': 'Fee Structures',
  collections: 'Collections',
  expenses: 'Expenses',
  approvals: 'Approvals',
  budgets: 'Budgets',
  reports: 'Financial Reports',
  'audit-trail': 'Audit Trail',

  // People sub-routes
  staff: 'Staff',
  payroll: 'Payroll',
  contracts: 'Contracts',
  'professional-development': 'Professional Development',
  'performance-reviews': 'Performance Reviews',
  department: 'Departments',
  tasks: 'Staff Tasks',
  parents: 'Parent Directory',
  '504-plans': '504 Plans',

  // Messages sub-routes
  inbox: 'Inbox',
  announcements: 'Announcements',
  meetings: 'Meetings',
  integrations: 'Integrations',

  // Analytics sub-routes
  academic: 'Academic Performance',
  financial: 'Financial Analytics',

  // Settings sub-routes
  organization: 'Organization',
  sea: 'State Education Agency',
  lea: 'District',
  esc: 'Service Center',
  account: 'My Account',
  preferences: 'Preferences',
  notifications: 'Notifications',
  security: 'Security',
  connections: 'Connections',
  general: 'General',
  schools: 'Schools',

  data: 'Import/Export',
  danger: 'Danger Zone',

  // Student Portal
  grades: 'My Grades',
  schedule: 'My Schedule',
  assignments: 'Assignments',

  // Parent Portal
  fees: 'Fee Payments',
  overview: 'Overview',

  // Special Programs sub-routes
  ieps: 'IEPs',
  goals: 'Goals & Objectives',
  accommodations: 'Accommodations',
  accessibility: 'Accessibility Services',
  counseling: 'Counseling',
  interventions: 'Interventions',

  // Common
  new: 'New',
}

/**
 * Maps route parameter names to i18n breadcrumb keys.
 */
const PARAM_KEYS: Record<string, string> = {
  studentId: 'breadcrumb.studentDetails',
  teacherId: 'breadcrumb.teacherDetails',
  staffId: 'breadcrumb.staffDetails',
  parentId: 'breadcrumb.parentDetails',
  classId: 'breadcrumb.classDetails',
  classroomId: 'breadcrumb.classroomDetails',
  schoolId: 'breadcrumb.schoolDetails',
}

const PARAM_FALLBACKS: Record<string, string> = {
  studentId: 'Student Details',
  teacherId: 'Teacher Details',
  staffId: 'Staff Details',
  parentId: 'Parent Details',
  classId: 'Class Details',
  classroomId: 'Classroom Details',
  schoolId: 'School details',
}

/**
 * Check if a string looks like a dynamic ID (UUID, numeric ID, etc.)
 */
function isDynamicSegment(segment: string): boolean {
  const uuidPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
  const shortIdPattern = /^[a-f0-9-]{8,}$/i
  const numericPattern = /^\d+$/

  return uuidPattern.test(segment) || shortIdPattern.test(segment) || numericPattern.test(segment)
}

/**
 * Segments that are route parameters (not standalone routes).
 */
const NON_NAVIGABLE_SEGMENTS = new Set(['sea', 'lea', 'esc', 'setup'])

/** The rest of the URL under a module's splat route, not a route parameter of its own. */
const SPLAT_PARAMS = new Set(['*', '_splat'])

/**
 * Pages whose last crumb would only repeat the one before it ("School profile ›
 * School details"): the trail ends at the parent, which becomes the current page.
 * Not the New school page, a static route with its own crumb.
 */
const DROP_LAST_CRUMB: RegExp[] = [/^\/settings\/organization\/schools\/(?!new$)[^/]+$/]

/** Pages a segment alone names too loosely ("new" is many pages). */
const PATH_CRUMBS: Record<string, string> = { '/academics/students/new': 'breadcrumb.admitStudent' }

/** Records whose approved frame draws no trail: the page names its way back itself. */
const NO_TRAIL: RegExp[] = [/^\/finance\/payments\/[^/]+\/receipt$/, /^\/messages\/sent\/all$/, /^\/finance\/invoices\/(?!(?:generate|repeats)$)[^/]+$/]

/** A family form's answers go back to the list of forms, so their trail starts there, not at Messages. */
const FORM_ANSWERS = /^\/messages\/sent\/(?!forms$)[^/]+$/
const FORM_LIST = '/messages/sent/forms'

/**
 * Id segments whose own path has no page; the crumb is left out of the trail.
 */
const PAGELESS_ID_PATHS: RegExp[] = [/^\/finance\/payments\/[^/]+$/, /^\/finance\/configuration\/discount-rules\/[^/]+$/]

/** Segments of a trail that have no page of their own. */
const PAGELESS_PATHS: RegExp[] = [/^\/people\/transport\/routes$/]

// ============================================================================
// BREADCRUMB TYPES
// ============================================================================

interface BreadcrumbItem {
  id: string
  label: string
  path: string
  isCurrentPage: boolean
  isDynamic: boolean
  isNonNavigable: boolean
  routeId?: string
  record?: boolean
}

// ============================================================================
// BREADCRUMBS COMPONENT
// ============================================================================

/**
 * A remote names one URL segment (a person, a classroom) with `edforge:crumb`
 * { segment, label, page? }. `page` names what is open under that record without
 * an address of its own (`?state=`), as the last crumb. `record`: the design
 * draws the last crumb of a record's page at the weight of the rest. `alone`: no
 * trail, for a page that did not open from the places above it. An empty
 * `label` takes the name back.
 */
const CRUMB_EVENT = 'edforge:crumb'

/**
 * A page that lives under one place and belongs to another (Enter scores is
 * under its class and reads "Exams › Unit test 2 › Science · 10 A") sends its
 * whole trail: `edforge:trail` { path, items }, the last item being the page.
 */
const TRAIL_EVENT = 'edforge:trail'

interface SentTrail {
  path: string
  items: { label: string; path?: string }[]
}

function useSentTrail(): SentTrail | null {
  const [sent, setSent] = useState<SentTrail | null>(null)
  useEffect(() => {
    const onTrail = (e: Event) => {
      const detail = (e as CustomEvent<Partial<SentTrail>>).detail
      setSent(detail?.path && detail.items?.length ? { path: detail.path, items: detail.items } : null)
    }
    window.addEventListener(TRAIL_EVENT, onTrail)
    return () => window.removeEventListener(TRAIL_EVENT, onTrail)
  }, [])
  return sent
}

interface CrumbName {
  label: string
  page?: string
  record?: boolean
  /** The page opened by itself (one's own papers, from Today): it draws no trail. */
  alone?: boolean
}

function useCrumbLabels(): Record<string, CrumbName> {
  const [labels, setLabels] = useState<Record<string, CrumbName>>({})
  useEffect(() => {
    const onCrumb = (e: Event) => {
      const { segment, label, page, record, alone } = (e as CustomEvent<{ segment?: string } & Partial<CrumbName>>).detail ?? {}
      // An empty label takes the name back, for a segment other pages share (`create`).
      if (segment && label !== undefined) setLabels((prev) => (prev[segment]?.label === label && prev[segment]?.page === page && prev[segment]?.alone === alone ? prev : { ...prev, [segment]: { label, page, record, alone } }))
    }
    window.addEventListener(CRUMB_EVENT, onCrumb)
    return () => window.removeEventListener(CRUMB_EVENT, onCrumb)
  }, [])
  return labels
}

/** Module roots a persona without a module level never sees as a page of their own. */
const MODULE_ROOTS = new Set(['/academics', '/finance', '/people'])

/**
 * The pages the sidebar, the dock and the module places open. The approved frames draw no trail on them:
 * a trail is only for a page deeper than one of them.
 */
const TOP_PAGES = new Set<string>([
  '/home',
  '/calendar',
  '/settings',
  ...MODULE_ROOTS,
  ...Object.values(MODULE_PLACES).flat().map((p) => p.href),
  ...Object.values(LEVEL_1).flat().map((p) => p.href),
  ...Object.values(PORTAL_PLACES).flat().map((p) => p.href),
].filter((href): href is string => !!href).map((href) => href.split('?')[0]))

/**
 * A staff persona's trail (P-4): a crumb that is one of the persona's places
 * takes the place's name; a teacher or accountant skips the module crumb.
 */
function personaTrail(trail: BreadcrumbItem[], persona: PhonePersona | null, t: (key: string, opts?: { defaultValue?: string }) => string): BreadcrumbItem[] {
  if (!persona || trail.length === 0) return trail
  const places = wideNavGroups(persona)[0]?.items ?? []
  const moduleLevel = hasModuleLevel(persona)
  return trail
    .filter((crumb) => moduleLevel || crumb.isCurrentPage || !MODULE_ROOTS.has(crumb.path))
    .map((crumb) => {
      const place = places.find((p) => p.href?.split('?')[0] === crumb.path)
      if (!place || crumb.isDynamic) return crumb
      return { ...crumb, label: place.labelKey ? t(place.labelKey) : t(`sidebar.${place.id}`, { defaultValue: place.label }) }
    })
}

/**
 * The v2 frame's trail: none on a page the role reaches as a place (Drive, Buses), no module crumb, and a crumb at a
 * place reads the place's word ("Classes › Grade 9 A", design 2.0.2). None on a settings page. Timetable is reached through its module and
 * reads it first ("Academics › Timetable").
 */
function v2Trail(trail: BreadcrumbItem[], pathname: string, role: V2Role, t: (key: string, opts?: { defaultValue?: string }) => string): BreadcrumbItem[] {
  const fromModule = trailsFromModule(pathname, role)
  if (!fromModule && (isPlacePage(pathname) || isSettingsSetupPage(pathname))) return []
  return trail
    .filter((crumb) => fromModule || crumb.isCurrentPage || !MODULE_ROOTS.has(crumb.path))
    .map((crumb) => {
      // The module's crumb reads the module's name, not its overview place's word.
      const place = crumb.isDynamic || (fromModule && MODULE_ROOTS.has(crumb.path)) ? null : placeRouteAt(crumb.path, role)
      if (!place) return crumb
      return { ...crumb, label: place.labelKey ? t(`phoneTabs.${place.labelKey}`, { defaultValue: place.word }) : place.word }
    })
}

/** A page's own view that hangs off it, which the URL holds in `?view=`. */
const VIEW_TRAILS: Record<string, string> = { '/messages?view=supervised': 'supervised' }

function viewTrail(pathname: string, view: unknown, t: (key: string) => string): BreadcrumbItem[] | null {
  const name = typeof view === 'string' ? VIEW_TRAILS[`${pathname}?view=${view}`] : undefined
  if (!name) return null
  const page = { isDynamic: false, isNonNavigable: false }
  return [
    { ...page, id: `crumb-${pathname}`, label: t(pathname.slice(1)), path: pathname, isCurrentPage: false },
    { ...page, id: `crumb-${name}`, label: t(`breadcrumb.${name}`), path: `${pathname}?view=${name}`, isCurrentPage: true },
  ]
}

export function Breadcrumbs() {
  const matches = useMatches()
  const view = useRouterState({ select: (state) => (state.location.search as { view?: unknown }).view })
  const { t: tNav } = useTranslation('nav')
  const { t: tPortal } = useTranslation('portal')
  const named = useCrumbLabels()
  const sent = useSentTrail()
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, activeSchoolId)

  /**
   * Translate a URL segment to a localized label.
   * Priority: breadcrumb.{segment} → top-level nav key → ROUTE_LABELS fallback → title-case
   */
  const getSegmentLabel = (segment: string): string => {
    // Try breadcrumb-specific key first (handles hyphenated segments like "grade-levels")
    const breadcrumbKey = `breadcrumb.${segment}`
    const breadcrumbResult = tNav(breadcrumbKey, { defaultValue: '' })
    if (breadcrumbResult) return breadcrumbResult

    // Try top-level nav key (handles simple segments like "students", "settings")
    const topLevelResult = tNav(segment, { defaultValue: '' })
    if (topLevelResult) return topLevelResult

    // Fallback to static map
    if (ROUTE_LABELS[segment]) return ROUTE_LABELS[segment]

    // Last resort: title-case
    return segment
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  const getParamLabel = (paramKey: string): string => {
    const i18nKey = PARAM_KEYS[paramKey]
    if (i18nKey) {
      return tNav(i18nKey, { defaultValue: PARAM_FALLBACKS[paramKey] || 'Details' })
    }
    return PARAM_FALLBACKS[paramKey] ||
      paramKey.charAt(0).toUpperCase() + paramKey.slice(1).replace(/Id$/, ' Details')
  }

  const trail = useMemo<BreadcrumbItem[]>(() => {
    if (!matches || matches.length === 0) return []

    const currentMatch = matches[matches.length - 1]
    const pathname = currentMatch?.pathname || '/'

    if (pathname === '/' || TOP_PAGES.has(pathname.replace(/\/+$/, '')) || NO_TRAIL.some((re) => re.test(pathname))) {
      return []
    }

    const segments = pathname.split('/').filter(Boolean)

    const params: Record<string, string> = {}
    matches.forEach(match => {
      if (match.params) {
        Object.assign(params, match.params)
      }
    })

    const items: BreadcrumbItem[] = segments.flatMap((segment, index) => {
      const path = '/' + segments.slice(0, index + 1).join('/')
      const isCurrentPage = index === segments.length - 1
      // A route parameter is an id whatever it looks like (slugs such as "school-e2e" included).
      // Not the module's splat: on a one-segment page (/academics/curriculum) it equals the segment.
      const paramKey = Object.keys(params).find(key => !SPLAT_PARAMS.has(key) && params[key] === segment)
      const isDynamic = isDynamicSegment(segment) || !!paramKey
      const isNonNavigable = NON_NAVIGABLE_SEGMENTS.has(segment)
      if (isDynamic && !isCurrentPage && PAGELESS_ID_PATHS.some(re => re.test(path))) return []
      if (!isCurrentPage && PAGELESS_PATHS.some(re => re.test(path))) return []
      const matchingRoute = matches.find(m => m.pathname === path)

      let label: string
      if (PATH_CRUMBS[path]) {
        label = tNav(PATH_CRUMBS[path])
      } else if (named[segment]?.label) {
        label = named[segment].label
      } else if (isDynamic) {
        label = paramKey ? getParamLabel(paramKey) : tNav('breadcrumb.details', { defaultValue: 'Details' })
      } else {
        label = getSegmentLabel(segment)
      }

      const crumb: BreadcrumbItem = {
        id: `crumb-${path}`,
        label,
        path,
        isCurrentPage,
        isDynamic,
        isNonNavigable,
        routeId: matchingRoute?.routeId,
        record: named[segment]?.record,
      }
      const page = isCurrentPage ? named[segment]?.page : undefined
      if (!page) return [crumb]
      return [{ ...crumb, isCurrentPage: false }, { ...crumb, id: `crumb-${path}?page`, label: page, isDynamic: false, isNonNavigable: true }]
    })

    // "This school" pages read Settings › School profile › {page} (P-4, S7-11; was the
    // school's name, SS14): the page itself names the school picked at the top.
    // Their page names live under breadcrumb.schoolPage so the bare segments
    // ("grades", "attendance") keep their own labels elsewhere in the app.
    if (/^\/settings\/school(\/|$)/.test(pathname)) {
      const settingsCrumb = items.find((c) => c.path === '/settings')
      const found = items.find((c) => /^\/settings\/school\/[^/]+$/.test(c.path))
      const segment = found?.path.split('/').pop()
      const pageCrumb = found && { ...found, label: tNav(`breadcrumb.schoolPage.${segment}`, { defaultValue: found.label }) }
      const schoolCrumb: BreadcrumbItem = {
        id: 'crumb-/settings/school',
        label: tNav('breadcrumb.schoolPage.overview'),
        path: '/settings/school',
        isCurrentPage: !pageCrumb,
        isDynamic: false,
        isNonNavigable: false,
      }
      return [
        ...(settingsCrumb ? [settingsCrumb] : []),
        schoolCrumb,
        ...(pageCrumb ? [{ ...pageCrumb, isCurrentPage: true }] : []),
      ]
    }

    // Academics › Setup pages (moved from Settings, #711 PR-5) name the page, not the bare segment.
    if (/^\/academics\/setup\/[^/]+$/.test(pathname) && items.length > 0) {
      const last = items[items.length - 1]
      items[items.length - 1] = { ...last, label: tNav(`breadcrumb.schoolPage.${segments[2]}`, { defaultValue: last.label }) }
    }

    if (named[segments[segments.length - 1] ?? '']?.alone) return []

    if (DROP_LAST_CRUMB.some((re) => re.test(pathname)) && items.length > 1) {
      items.pop()
      items[items.length - 1] = { ...items[items.length - 1], isCurrentPage: true }
    }

    return items
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, tNav, named])

  useAssigned()
  const role = v2FrameOn() ? v2Role(user, activeSchoolId) : null
  const pathname = matches[matches.length - 1]?.pathname ?? '/'
  // Making or reading one family form sits under the list of forms, not under Messages.
  const formView = pathname === '/messages/send' && (matches[matches.length - 1]?.search as { view?: string } | undefined)?.view === 'form'
  const breadcrumbs = useMemo((): BreadcrumbItem[] => {
    if (sent && pathname.replace(/\/+$/, '').endsWith(sent.path)) {
      return sent.items.map((item, index) => ({
        id: `crumb-sent-${index}`,
        label: item.label,
        path: item.path ?? '',
        isCurrentPage: index === sent.items.length - 1,
        isDynamic: false,
        isNonNavigable: !item.path,
      }))
    }
    if (formView) {
      if (named.send?.label === 'Family forms') return []
      const crumb = (id: string, label: string, path: string, isCurrentPage: boolean): BreadcrumbItem => ({ id, label, path, isCurrentPage, isDynamic: false, isNonNavigable: false })
      return [crumb('crumb-forms', 'Family forms', FORM_LIST, false), crumb('crumb-form', named.send?.label ?? 'New family form', pathname, true)]
    }
    const chosen = viewTrail(pathname, view, tNav)
    if (chosen) return chosen
    const own = role ? v2Trail(trail, pathname, role, tNav) : personaTrail(trail, persona, tNav)
    if (pathname === FORM_LIST) return own.filter((crumb) => crumb.path !== '/messages/sent').map((crumb) => (crumb.path === FORM_LIST ? { ...crumb, label: 'Family forms' } : crumb))
    return FORM_ANSWERS.test(pathname) ? own.filter((crumb) => crumb.path !== '/messages') : own
  }, [trail, pathname, view, role, persona, tNav, formView, named, sent])

  // A family reads a record or a class from Today, and has no staff list to go back to.
  const familyPage =
    portalPersona(user, activeSchoolId) !== null &&
    (pathname.startsWith('/academics/students/') || /^\/academics\/classrooms\/[^/]+$/.test(pathname))

  // A student's scores hang off Today, as drawn: the exams list above the address is for staff.
  if (portalPersona(user, activeSchoolId) === 'student' && /^\/academics\/exams\/[^/]+$/.test(pathname)) {
    return (
      <nav aria-label="Breadcrumb navigation" className="min-w-0 text-[0.8125rem] leading-5.5 text-[rgb(var(--text-secondary))]">
        <ol className="m-0 flex min-w-0 list-none items-center gap-1 p-0">
          <li className="flex items-center gap-1">
            <Link to="/home" className="rounded-sm font-medium text-tint-ink no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint">{String(tPortal('myScores.back'))}</Link>
          </li>
          <li className="flex items-center gap-1">
            <span aria-hidden="true">›</span>
            <span aria-current="page" className="font-semibold text-[rgb(var(--text-primary))]">{String(tPortal('myScores.title'))}</span>
          </li>
        </ol>
      </nav>
    )
  }

  // A trail of the page alone says nothing the title does not.
  if (familyPage || breadcrumbs.length < 2) {
    return null
  }

  if (role) {
    return (
      <nav aria-label="Breadcrumb navigation" className="min-w-0 text-[0.8125rem] leading-5.5 text-[rgb(var(--text-secondary))]">
        <ol className="m-0 flex min-w-0 list-none items-center gap-1 p-0">
          {breadcrumbs.map((crumb, index) => (
            <li key={crumb.id} className="flex min-w-0 items-center gap-1">
              {index > 0 && <span aria-hidden="true">›</span>}
              {crumb.isCurrentPage || crumb.isNonNavigable ? (
                <span
                  className={cn('max-w-52 truncate', crumb.isCurrentPage && !crumb.record && 'font-semibold text-[rgb(var(--text-primary))]')}
                  aria-current={crumb.isCurrentPage ? 'page' : undefined}
                  title={crumb.label}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.path}
                  activeOptions={{ exact: true }}
                  className="max-w-36 truncate rounded-sm font-medium text-tint-ink no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
                  title={crumb.label}
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
    )
  }

  return (
    <nav
      aria-label="Breadcrumb navigation"
      className="flex items-center gap-1.5 text-sm md:max-lg:text-[0.9375rem]"
    >
      <ol className="flex items-center gap-1.5 list-none m-0 p-0">
          {breadcrumbs.map((crumb, index) => (
            <li
              key={crumb.id}
              className="flex items-center gap-1.5"
            >
              {/* Separator (except for first item) */}
              {index > 0 && (
                <ChevronRight
                  className="w-3.5 h-3.5 text-[rgb(var(--text-tertiary))] flex-shrink-0"
                  aria-hidden="true"
                />
              )}

              {/* Breadcrumb item */}
              {crumb.isCurrentPage || crumb.isNonNavigable ? (
                <span
                  className={cn(
                    crumb.isCurrentPage
                      ? 'font-medium text-[rgb(var(--text-primary))]'
                      : 'text-[rgb(var(--text-tertiary))]',
                    'max-w-52 truncate'
                  )}
                  aria-current={crumb.isCurrentPage ? 'page' : undefined}
                  title={crumb.label}
                >
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.path}
                  className={cn(
                    'flex items-center gap-1.5 md:max-lg:min-h-11',
                    'text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))]',
                    'transition-colors duration-150',
                    'max-w-36 truncate',
                    'hover:underline underline-offset-2',
                    'focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.50)] focus:ring-offset-1 rounded-sm'
                  )}
                  title={crumb.label}
                >
                  <span className="truncate">{crumb.label}</span>
                </Link>
              )}
            </li>
          ))}
      </ol>
    </nav>
  )
}
