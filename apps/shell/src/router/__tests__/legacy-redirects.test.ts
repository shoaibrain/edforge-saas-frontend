/**
 * S2-01: every old URL in the legacy table lands on a page the app serves
 * (shell or module route), never on another old URL, and the shell router
 * answers each `from` with a redirect route.
 */
import { describe, expect, it, vi } from 'vitest'
import type { AnyRoute } from '@tanstack/react-router'
import { LEGACY_REDIRECTS, legacyPaths, legacyTarget } from '../legacy-redirects'
import { yearSetupLink } from '../../pages/academics-setup/year/search'
import { router as shellRouter } from '../../router'
import { router as academicsRouter } from '../../../../academics/src/router'
import { router as financeRouter } from '../../../../finance/src/router'
import { router as peopleRouter } from '../../../../people/src/router'

vi.setConfig({ testTimeout: 60_000 })

/** Every full path the app serves: shell routes plus each module's routes under its mount. */
function servedPaths(): string[] {
  const paths = new Set<string>()
  const add = (routes: Record<string, AnyRoute>, mount = '') => {
    for (const r of Object.values(routes)) {
      if (r.isRoot) continue
      const own = r.fullPath === '/' ? '' : r.fullPath.replace(/\/$/, '')
      paths.add(`${mount}${own}` || '/')
    }
  }
  add(shellRouter.routesById as Record<string, AnyRoute>)
  add(academicsRouter.routesById as Record<string, AnyRoute>, '/academics')
  add(financeRouter.routesById as Record<string, AnyRoute>, '/finance')
  add(peopleRouter.routesById as Record<string, AnyRoute>, '/people')
  return [...paths].filter((p) => !p.endsWith('/$')) // a splat is a mount, not a page
}

const asPattern = (path: string) => new RegExp(`^${path.replace(/\$[A-Za-z_]\w*/g, '[^/]+')}$`)

describe('legacy redirects (S2-01)', () => {
  const served = servedPaths().map(asPattern)
  const froms = new Set(legacyPaths())

  it.each(LEGACY_REDIRECTS.map((e) => [`${e.from}${e.when ? `?${new URLSearchParams(e.when as Record<string, string>)}` : ''}`, e.to]))(
    '%s → %s lands on a page the app serves',
    (_from, to) => {
      expect(served.some((p) => p.test(to)), `${to} is not a route`).toBe(true)
      expect(froms.has(to), `${to} is itself an old URL`).toBe(false)
    },
  )

  it('the shell router has a redirect route for every old path', () => {
    const shellPaths = new Set(Object.values(shellRouter.routesById as Record<string, AnyRoute>).map((r) => r.fullPath.replace(/\/$/, '') || '/'))
    for (const from of froms) expect(shellPaths.has(from), from).toBe(true)
  })

  it('/settings?tab= goes to the page that replaced the tab, keeping the other params', () => {
    expect(legacyTarget('/settings', { tab: 'account', schoolId: 's1' })).toEqual({ to: '/settings/account', search: { schoolId: 's1' } })
    expect(legacyTarget('/settings/', { tab: 'users' })).toEqual({ to: '/settings/organization/access', search: {} })
    expect(legacyTarget('/settings', { tab: 'nonsense' })).toBeNull()
    expect(legacyTarget('/settings', {})).toBeNull()
  })

  it('moved Settings pages keep the query; folded ones drop it', () => {
    expect(legacyTarget('/settings/access', { q: 'asha' })).toEqual({ to: '/settings/organization/access', search: { q: 'asha' } })
    expect(legacyTarget('/settings/general', { q: 'x' })).toEqual({ to: '/settings/preferences', search: {} })
  })

  it('the old Roles & permissions URL: Assignments goes to Users & access, anything else to its Roles tab', () => {
    expect(legacyTarget('/settings/security-policies', { tab: 'assignments' })).toEqual({ to: '/settings/organization/access', search: {} })
    expect(legacyTarget('/settings/security-policies', { tab: 'roles' })).toEqual({ to: '/settings/organization/access', search: { tab: 'roles' } })
    expect(legacyTarget('/settings/security-policies')).toEqual({ to: '/settings/organization/access', search: { tab: 'roles' } })
  })

  it('old Roles and Activity links land on their tab of Users & access in one hop (#1160)', () => {
    expect(legacyTarget('/settings', { tab: 'rbac', keep: '1' })).toEqual({ to: '/settings/organization/access', search: { keep: '1', tab: 'roles' } })
    expect(legacyTarget('/settings', { tab: 'audit' })).toEqual({ to: '/settings/organization/access', search: { tab: 'activity' } })
    expect(legacyTarget('/people/roles', { q: 'x' })).toEqual({ to: '/settings/organization/access', search: { q: 'x', tab: 'roles' } })
  })

  it('academics (S2-02): old pages go to Classrooms, Curriculum and Students, carrying the classroom', () => {
    expect(legacyTarget('/academics/students/profiles')).toEqual({ to: '/academics/students', search: {} })
    expect(legacyTarget('/academics/sections/section-1/roster')).toEqual({ to: '/academics/classrooms/section-1', search: { tab: 'people' } })
    expect(legacyTarget('/academics/scheduling/section-1')).toEqual({ to: '/academics/classrooms/section-1', search: {} })
    expect(legacyTarget('/academics/rostering', { tab: 'x' })).toEqual({ to: '/academics/classrooms', search: {} })
    expect(legacyTarget('/academics/attendance/dashboard')).toEqual({ to: '/academics/classrooms', search: { tab: 'attendance' } })
    expect(legacyTarget('/academics/courses')).toEqual({ to: '/academics/curriculum', search: { tab: 'courses' } })
    expect(legacyTarget('/academics/sections//roster')).toBeNull()
    expect(legacyTarget('/academics/classrooms/section-1')).toBeNull()
  })

  it('finance (S2-03): the /billing prefix is flattened, the dashboard is the overview, bulk generate is the Batch tab', () => {
    expect(legacyTarget('/finance/billing')).toEqual({ to: '/finance/invoices/generate', search: {} })
    expect(legacyTarget('/finance/billing/payments')).toEqual({ to: '/finance/payments', search: {} })
    expect(legacyTarget('/finance/dashboard')).toEqual({ to: '/finance', search: {} })
    expect(legacyTarget('/finance/invoices/bulk-generate')).toEqual({ to: '/finance/invoices/generate', search: { mode: 'batch' } })
    expect(legacyTarget('/finance/invoices/inv-1')).toBeNull()
  })

  it('analytics (S2-05): the deleted area lands on Today, at any depth', () => {
    expect(legacyTarget('/analytics')).toEqual({ to: '/home', search: {} })
    expect(legacyTarget('/analytics/x')).toEqual({ to: '/home', search: {} })
    expect(legacyTarget('/analytics/dashboard/adoption', { range: '30d' })).toEqual({ to: '/home', search: {} })
    expect(legacyTarget('/analyticsx')).toBeNull()
  })

  it('teachers (S2-06): the old Teachers page is Staff filtered to teachers', () => {
    expect(legacyTarget('/academics/teachers', { q: 'x' })).toEqual({ to: '/people/staff', search: { job: 'teacher' } })
  })

  it('access (S2-14): People › Access and Roles are Settings › Organization, keeping the query', () => {
    expect(legacyTarget('/people/access', { tab: 'assignments', q: 'asha' })).toEqual({ to: '/settings/organization/access', search: { tab: 'assignments', q: 'asha' } })
    expect(legacyTarget('/people/roles', { role: 'Teacher' })).toEqual({ to: '/settings/organization/access', search: { role: 'Teacher', tab: 'roles' } })
    expect(legacyTarget('/people/accessx')).toBeNull()
  })

  it('calendar (S2-11): the remote calendar is the shell /calendar page', () => {
    expect(legacyTarget('/academics/calendar')).toEqual({ to: '/calendar', search: {} })
    expect(legacyTarget('/academics/calendarx')).toBeNull()
  })

  it('school year (S5-10): the old planner URL lands on the School year planner, the school day on Periods and bells', () => {
    expect(legacyTarget('/settings/school/year')).toEqual({ to: '/academics/setup/year', search: {} })
    expect(legacyTarget('/settings/school/year', { step: 'dates' })).toEqual({ to: '/academics/setup/year', search: {} })
    expect(legacyTarget('/settings/school/year', { step: 'terms' })).toEqual({ to: '/academics/setup/year', search: { panel: 'terms' } })
    expect(legacyTarget('/settings/school/year', { step: 'holidays' })).toEqual({ to: '/academics/setup/year', search: { panel: 'holidays' } })
    expect(legacyTarget('/settings/school/year', { step: 'day' })).toEqual({ to: '/academics/setup/day', search: {} })
    expect(legacyTarget('/settings/school/year/', { step: 'nonsense', q: 'x' })).toEqual({ to: '/academics/setup/year', search: {} })
    expect(legacyTarget('/settings/school/yearx')).toBeNull()
  })

  it('school year (S5-10): the step map matches the planner links Settings uses', () => {
    for (const step of [undefined, 'dates', 'terms', 'holidays', 'day']) {
      const { to, search } = yearSetupLink(step)
      expect(legacyTarget('/settings/school/year', step ? { step } : {}), String(step)).toEqual({ to, search })
    }
  })

  it('report card (S2-07): the old A–F/GPA report card is Students', () => {
    expect(legacyTarget('/academics/classrooms/report-card', { studentId: 'stu-1' })).toEqual({ to: '/academics/students', search: {} })
  })

  it('a page that is not in the table is left alone', () => {
    expect(legacyTarget('/settings/account')).toBeNull()
    expect(legacyTarget('/home')).toBeNull()
  })
  it('lands About, Attendance and Branding on their School profile section (C-04)', () => {
    expect(legacyTarget('/settings/school/about')).toEqual({ to: '/settings/school', search: {}, hash: 'identity' })
    expect(legacyTarget('/settings/school/attendance')).toEqual({ to: '/settings/school', search: {}, hash: 'attendance' })
    expect(legacyTarget('/settings/branding')).toEqual({ to: '/settings/school', search: {}, hash: 'identity' })
    expect(legacyTarget('/settings', { tab: 'branding' })).toEqual({ to: '/settings/school', search: {}, hash: 'identity' })
  })
})
