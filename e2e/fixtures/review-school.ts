/**
 * The review school as an e2e mock layer: the school the approved design
 * screens draw, served to a Playwright page from the same MSW handler sets
 * the vitest suites read (test-utils/mocks/*, test-utils/scenarios/*).
 *
 *   await mockReviewSchool(page, { persona: 'admin', scenario: 'academics-students-list:default' })
 *
 * Academics and Finance draw Scoggins Middle School; People draws Janata
 * Secondary School. All three are Wednesday 1 Poush 2083 (16 December 2026),
 * 10:20 AM in Kathmandu, and the page's clock is frozen there. The signed-in
 * person carries the design's persona name (Asha Thapa, Kishor KC, ...) and
 * the school the screen's area draws, so the chrome reads like the frame.
 *
 * The scenario's own handlers answer first, then the three modules' default
 * reads, so a page that reads across modules (Today) is served too. A request
 * none of them answers falls through to mockShellApi.
 */

import type { Page } from '@playwright/test'
import type { RequestHandler } from 'msw'
import { academicsScenario, scenarioNames as academicsNames } from '../../test-utils/mocks/academics-scenarios'
import { peopleScenarios } from '../../test-utils/mocks/people/scenarios'
import { createPeopleHandlers } from '../../test-utils/mocks/people/handlers'
import { financeHandlers, financeScenarios } from '../../test-utils/scenarios/finance'
import { SHELL_CALENDAR_NOW, shellCalendarScenarios } from '../../test-utils/scenarios/shell-calendar'
import { familyTodayScenarios } from '../../test-utils/scenarios/family-today'
import { reviewWorld } from '../../test-utils/fixtures/finance-review'
import { REVIEW_NOW } from '../../test-utils/fixtures/review-school'
import { PEOPLE_IDS, PEOPLE_NOW, SCHOOL_NAME as PEOPLE_SCHOOL } from '../../test-utils/fixtures/people-school'
import { E2E_TENANT, ROLE_USERS } from './role-data.mjs'
import type { E2ERole } from './role-data.mjs'
import { serveHandlers } from './msw-route'

/** The design kit's personas (design-review/src/shell/kit.js PERSONAS). */
export const REVIEW_PERSONAS: Record<string, { first: string; last: string; role: E2ERole }> = {
  admin: { first: 'Asha', last: 'Thapa', role: 'TenantAdmin' },
  principal: { first: 'Bishnu Prasad', last: 'Gautam', role: 'Principal' },
  teacher: { first: 'Ramesh', last: 'Adhikari', role: 'Teacher' },
  accountant: { first: 'Kishor', last: 'KC', role: 'Accountant' },
  nurse: { first: 'Gita', last: 'Bhandari', role: 'Nurse' },
  vp: { first: 'Kamala', last: 'Shrestha', role: 'VicePrincipal' },
  counselor: { first: 'Gita', last: 'Poudel', role: 'Counselor' },
  staff: { first: 'Prakash', last: 'Rai', role: 'Staff' },
  warden: { first: 'Dil Kumari', last: 'Sherpa', role: 'Staff' },
  driver: { first: 'Hari Bahadur', last: 'Thapa', role: 'Staff' },
  parent: { first: 'Sarita', last: 'Sharma', role: 'Parent' },
}

const SCOGGINS = 'Scoggins Middle School'
const SHELL_OTHER_SCHOOLS = [
  { schoolId: '00000001-0000-4000-8000-000000000002', name: 'Janata Secondary School', schoolCode: 'JSS-02' },
  { schoolId: '00000001-0000-4000-8000-000000000003', name: 'Saraswati Secondary School', schoolCode: 'SSS-03' },
]

/** The school name a screen's frame draws. */
export function reviewSchoolName(scenario?: string): string {
  return scenario?.startsWith('people-') ? PEOPLE_SCHOOL : SCOGGINS
}

/** The handlers for a `<screen id>:<state>` scenario; undefined when no module defines it. */
export function reviewScenario(name: string): RequestHandler[] | undefined {
  if (name.startsWith('academics-')) return academicsNames.includes(name) ? academicsScenario(name) : undefined
  if (name.startsWith('finance-')) return financeScenarios[name]
  if (name.startsWith('people-')) return peopleScenarios[name]
  if (name.startsWith('shell-today-parent')) return familyTodayScenarios[name]
  if (name.startsWith('shell-calendar-')) return shellCalendarScenarios[name]
  return undefined
}

export interface ReviewSchoolOptions {
  /** The design persona (admin, principal, teacher, accountant, nurse, parent). */
  persona: string
  /** `<screen id>:<state>`: the state's handlers answer before the defaults. */
  scenario?: string
  /** Fail when the scenario is unknown (the parity harness); default true. */
  strict?: boolean
}

export async function mockReviewSchool(page: Page, opts: ReviewSchoolOptions): Promise<void> {
  const persona = REVIEW_PERSONAS[opts.persona] ?? REVIEW_PERSONAS.admin
  const school = reviewSchoolName(opts.scenario)
  const own = opts.scenario ? reviewScenario(opts.scenario) : []
  if (!own && opts.strict !== false) throw new Error(`No review-school scenario named ${opts.scenario}`)

  await page.clock.setFixedTime(new Date(opts.scenario?.startsWith('people-') ? PEOPLE_NOW : opts.scenario?.startsWith('shell-calendar-') ? SHELL_CALENDAR_NOW : REVIEW_NOW))

  await serveHandlers(page, [
    ...(own ?? []),
    ...academicsScenario('academics-students-list:default'),
    ...financeHandlers(reviewWorld()),
    ...createPeopleHandlers(),
  ], {
    skip: (url) => /^\/api\/(users\/me(\/|$)|tenants\/)/.test(url.pathname),
    rewrite: school === PEOPLE_SCHOOL ? (url) => new URL(url.href.replaceAll(E2E_TENANT.schoolId, PEOPLE_IDS.schoolId)) : undefined,
  })

  // The signed-in person and the school, in the frame's names; the rest of the session is mockShellApi's.
  const user = ROLE_USERS[persona.role]
  const name = `${persona.first} ${persona.last}`
  // The People dataset's staff belong to its own school id; the signed-in person must be assigned to it.
  const schoolId = opts.scenario?.startsWith('people-') ? PEOPLE_IDS.schoolId : E2E_TENANT.schoolId
  const mine = Object.entries(user.assignments as Record<string, string>).map(([id, role]) => [id === E2E_TENANT.schoolId ? schoolId : id, role] as const)
  // The calendar's design draws the organization with three schools: the school line under the title offers the switch.
  const others = opts.scenario?.startsWith('shell-calendar-') ? SHELL_OTHER_SCHOOLS : []
  const assignments = [...mine, ...others.map((o) => [o.schoolId, mine[0]?.[1] ?? 'Teacher'] as const)]
  await page.route('**/api/users/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            id: user.id,
            email: user.email,
            name,
            displayName: name,
            firstName: persona.first,
            lastName: persona.last,
            tenantId: E2E_TENANT.tenantId,
            tenantName: school,
            globalRole: user.globalRole,
            ...(others.length > 0 && { defaultSchoolId: schoolId }),
            assignments: assignments.map(([schoolId, role]) => ({ schoolId, schoolName: school, role })),
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          }),
        })
      : route.fallback(),
  )
  await page.route('**/api/schools?**', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            items: [
              {
                schoolId,
                tenantId: E2E_TENANT.tenantId,
                name: school,
                schoolCode: 'SMS-01',
                schoolType: 'secondary',
                status: 'active',
                calendarSystem: 'bikram_sambat',
                currentAcademicYearId: E2E_TENANT.academicYearId,
                enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
              },
              ...others.map((o) => ({
                schoolId: o.schoolId,
                tenantId: E2E_TENANT.tenantId,
                name: o.name,
                schoolCode: o.schoolCode,
                schoolType: 'secondary',
                status: 'active',
                calendarSystem: 'bikram_sambat',
                currentAcademicYearId: E2E_TENANT.academicYearId,
                enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
              })),
            ],
            hasMore: false,
          }),
        })
      : route.fallback(),
  )
}
