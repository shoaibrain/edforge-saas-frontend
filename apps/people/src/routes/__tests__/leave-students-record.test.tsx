/**
 * People › Leave › Students: recording the leave a family asked for in person
 * or by phone, on the sample school (Wed Feb 10, 2027).
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { featureSwitchesKey } from '@edforge/api-client/features'
import { initI18n } from '@edforge/i18n'
import type { SchoolRole } from '@edforge/types'
import { resetViewport, setDesktop } from '../../../../../test-utils/phone'
import { SAMPLE } from '../../../../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const net = vi.hoisted(() => ({ online: true }))
const flag = vi.hoisted(() => ({ on: true }))
const go = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/people/staff' }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: () => flag.on }))
vi.mock('@edforge/config/school-context-channel', async (orig) => ({ ...(await orig<object>()), navigateApp: go }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object; formatSchoolTime: (value: string | Date, options?: object) => string }>()
  return { ...real, formatSchoolTime: (value: string | Date, options?: object) => real.formatSchoolTime(value, { ...options, timeZone: 'America/Denver' }), useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: 'gregorian' }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast: toasts }))

import LeavePage from '../leave'

type Who = 'TenantAdmin' | SchoolRole
function open(who: Who) {
  const admin = who === 'TenantAdmin'
  const user = { id: 'me', email: 'me@school.example', name: 'Me', globalRole: admin ? 'TenantAdmin' : 'StandardUser', tenantId: SAMPLE.tenant.id, assignments: admin ? {} : { [SCHOOL]: who } }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(featureSwitchesKey(), { acadStudentLeave: true })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<LeavePage />, { wrapper: Providers })
}
const section = (name: string | RegExp) => screen.findByRole('region', { name }, { timeout: 4000 })
beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  route.search = { whose: 'students' }
  net.online = true
  flag.on = true
  server.use(...sampleSchoolHandlers({ persona: 'principal' }))
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})


const ZOE = { studentId: 'st-zoe', firstName: 'Zoe', lastName: 'Morris', currentGradeLevel: '8', classSection: 'B' }
const ADA = { studentId: 'st-ada', firstName: 'Zoe', lastName: 'Ada', currentGradeLevel: '3', classSection: 'A' }
const sent = vi.fn()
const theirs = (items: object[] = []) => server.use(http.get('/api/academics/students/:studentId/leave-requests', () => HttpResponse.json({ items })))
const roster = () =>
  server.use(
    http.get('/api/academics/students', ({ request }) => {
      const p = new URL(request.url).searchParams
      if (!p.get('search')) return undefined
      return HttpResponse.json({ items: p.get('sectionId') ? [ZOE] : [ZOE, ADA], hasMore: false })
    }),
  )
const saves = (status = 201) =>
  server.use(
    http.post('/api/academics/students/:studentId/leave-requests', async ({ request, params }) => {
      sent(params.studentId, await request.json())
      return status === 201 ? HttpResponse.json({ leaveId: 'lv-1', studentId: params.studentId, version: 1 }, { status }) : HttpResponse.json({ message: 'no' }, { status })
    }),
  )

async function fill(said = 'Dentist, all day.') {
  const form = await screen.findByRole('dialog', undefined, { timeout: 4000 })
  await userEvent.type(within(form).getByRole('textbox', { name: 'Who' }), 'zo')
  await userEvent.click(await within(form).findByRole('button', { name: /Zoe Morris/ }))
  if (said) await userEvent.type(within(form).getByRole('textbox', { name: 'What the family said' }), said)
  return form
}

describe('record leave for a student', () => {
  beforeEach(() => {
    route.search = { whose: 'students', rec: true }
    roster()
    theirs()
    saves()
  })

  it('the Record leave button opens it', async () => {
    route.search = { whose: 'students' }
    open('Principal')
    await userEvent.click(await screen.findByRole('button', { name: 'Record leave' }, { timeout: 4000 }))
    const { search } = route.navigate.mock.lastCall![0] as { search: (p: object) => object }
    expect(search({ whose: 'students' })).toEqual({ whose: 'students', rec: true })
  })

  it('asks who first, then records for the school day with an Undo that takes it back', async () => {
    const cancelled = vi.fn()
    server.use(
      http.patch('/api/academics/students/:studentId/leave-requests/:leaveId', async ({ request }) => {
        cancelled(await request.json())
        return HttpResponse.json({})
      }),
    )
    open('Principal')
    const empty = await screen.findByRole('dialog', undefined, { timeout: 4000 })
    expect(within(empty).getByText('Pick who will be away')).toBeInTheDocument()
    expect(within(empty).queryByRole('radiogroup')).toBeNull()
    const form = await fill('')
    const button = await within(form).findByRole('button', { name: 'Record leave' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.type(within(form).getByRole('textbox', { name: 'What the family said' }), 'Dentist, all day.')
    await userEvent.click(within(form).getByRole('radio', { name: 'Tomorrow' }))
    expect(await within(form).findByText('Thursday, Feb 11 · 1 school day')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Record 1 school day' }))
    await waitFor(() => expect(sent).toHaveBeenCalledWith('st-zoe', { fromDate: '2027-02-11', toDate: '2027-02-11', category: 'sick', reason: 'Dentist, all day.' }))
    await waitFor(() => expect(toasts.success).toHaveBeenCalled())
    const [said, { action }] = toasts.success.mock.lastCall as [string, { action: { label: string; onClick: () => void } }]
    expect(said).toBe('Leave recorded for Zoe. It waits for a decision.')
    action.onClick()
    await waitFor(() => expect(cancelled).toHaveBeenCalledWith({ action: 'cancel', version: 1 }))
  })

  it('names the leave already on those days and records nothing', async () => {
    theirs([{ leaveId: 'old', studentId: 'st-zoe', fromDate: TODAY, toDate: '2027-02-12', status: 'approved' }])
    open('Principal')
    const form = await fill()
    expect(await within(form).findByRole('alert')).toHaveTextContent('Zoe already has leave from Feb 10 to 12. Open it')
    expect(within(form).getByText('Pick days that aren’t already asked for')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Record leave' })).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(within(form).getByRole('button', { name: 'Open it' }))
    expect(go).toHaveBeenCalledWith('/academics/students/st-zoe')
  })

  it('a save that fails keeps what was typed and offers to try again', async () => {
    saves(500)
    open('Principal')
    const form = await fill()
    await userEvent.click(await within(form).findByRole('button', { name: 'Record 1 school day' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Didn’t record it. What you typed is still here.')
    expect(within(form).getByRole('textbox', { name: 'What the family said' })).toHaveValue('Dentist, all day.')
    expect(within(form).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(toasts.success).not.toHaveBeenCalled()
  })

  it('offline: the button that opens it is off', async () => {
    net.online = false
    route.search = { whose: 'students' }
    open('Principal')
    expect(await screen.findByRole('button', { name: 'Record leave' }, { timeout: 4000 })).toBeDisabled()
  })

  it('a class teacher finds only their homeroom', async () => {
    server.use(...sampleSchoolHandlers({ persona: 'teacher' }))
    roster()
    theirs()
    server.use(
      http.get('/api/users/:userId', () => HttpResponse.json({ userId: 'me', staffId: 'staff-1' })),
      http.get('/api/academics/sections/class-teachers', () =>
        HttpResponse.json({ academicYearId: 'y', items: [{ staffId: 'staff-1', sections: [{ sectionId: 'sec-8b', sectionName: '8 B', gradeLevel: '8', sectionLetter: 'B' }] }] }),
      ),
    )
    open('Teacher')
    const form = await screen.findByRole('dialog', undefined, { timeout: 4000 })
    expect(within(form).getByText('Students of 8 B, your homeroom.')).toBeInTheDocument()
    await userEvent.type(within(form).getByRole('textbox', { name: 'Who' }), 'zo')
    expect(await within(form).findByRole('button', { name: /Zoe Morris/ })).toBeInTheDocument()
    expect(within(form).queryByRole('button', { name: /Zoe Ada/ })).toBeNull()
  })

  it('a teacher with no homeroom is not offered it', async () => {
    server.use(...sampleSchoolHandlers({ persona: 'teacher' }))
    server.use(http.get('/api/academics/sections/class-teachers', () => HttpResponse.json({ academicYearId: 'y', items: [] })))
    open('Teacher')
    await section(/^Waiting for you/)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Record leave' })).toBeNull()
  })
})
