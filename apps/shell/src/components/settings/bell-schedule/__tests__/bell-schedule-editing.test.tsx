/**
 * Bell schedule and class period editing (Settings → school → Academic setup →
 * Bell schedule), mocked at the apiGet/apiPatch/apiPost/apiDelete boundary.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UserIdentity } from '@edforge/types'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import type { BellScheduleResponseDto } from '@aibrains/shared-types'

vi.mock('@/lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'
import { BellScheduleCard } from '../BellScheduleCard'
import { ClassPeriodsPanel } from '../ClassPeriodsPanel'

const SCHOOL = 'school-hill'
const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
/** Writes ask the shell's generic 403 toast to stay quiet: the screen explains refusals itself. */
const quiet = { meta: { gracefulDegradation: true } }

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }

const period = (name: string, start: string, end: string, n: number) => ({
  classPeriodName: name, periodNumber: n, periodType: 'instructional' as const, startTime: start, endTime: end,
  durationMinutes: 45, isAcademic: true,
})

function schedule(overrides: Partial<BellScheduleResponseDto> = {}): BellScheduleResponseDto {
  return {
    bellScheduleId: 'bs-1', schoolId: SCHOOL, tenantId: 't1', bellScheduleName: 'Regular Day', totalInstructionalTime: 90,
    dayType: 'regular', classPeriods: [period('Period 1', '10:00', '10:45', 0), period('Period 2', '10:45', '11:30', 1)],
    effectiveDate: '2026-04-14', isDefault: false, isActive: true, periodCount: 2, instructionalPeriodCount: 2,
    createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z',
    ...overrides,
  }
}

function refusal() {
  return Object.assign(new Error('Forbidden'), {
    response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden resource' } },
  })
}

function conflict(message: string) {
  return Object.assign(new Error('Conflict'), {
    response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', message } },
  })
}

function wrap(ui: ReactNode, server: Partial<ABACContextValue> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: ADMIN, activeSchoolId: SCHOOL, ...server }}>{ui}</ABACContext.Provider>
    </QueryClientProvider>,
  )
}

const card = (s = schedule()) => wrap(<BellScheduleCard schoolId={SCHOOL} schedule={s} calendarSystem="gregorian" canEdit canDelete />)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('BellScheduleCard', () => {
  it('edits a period and sends the whole list in start-time order', async () => {
    mock(apiPatch).mockResolvedValue(schedule())
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Period 1' }))
    fireEvent.change(screen.getByLabelText(/Start Time/), { target: { value: '11:30' } })
    fireEvent.change(screen.getByLabelText(/End Time/), { target: { value: '12:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(1))
    const [url, body] = mock(apiPatch).mock.calls[0]
    expect(url).toBe(`/schools/${SCHOOL}/bell-schedules/bs-1`)
    expect(body.classPeriods.map((p: { classPeriodName: string; periodNumber: number; durationMinutes: number }) => [p.classPeriodName, p.periodNumber, p.durationMinutes])).toEqual([
      ['Period 2', 0, 45],
      ['Period 1', 1, 45],
    ])
    expect(toast.success).toHaveBeenCalledWith('Period saved')
  })

  it('adds a period after the last one', async () => {
    mock(apiPatch).mockResolvedValue(schedule())
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Add Period' }))
    expect(screen.queryByLabelText(/Period set/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Start Time/)).toHaveValue('11:30')
    fireEvent.change(screen.getByLabelText(/Period Name/), { target: { value: 'Lunch' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(1))
    const body = mock(apiPatch).mock.calls[0][1]
    expect(body.classPeriods).toHaveLength(3)
    expect(body.classPeriods[2]).toMatchObject({ classPeriodName: 'Lunch', startTime: '11:30', endTime: '12:15', periodNumber: 2 })
  })

  it('removes a period after a confirm that says it cannot be undone', async () => {
    mock(apiPatch).mockResolvedValue(schedule())
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Period 2' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText("Remove Period 2 from Regular Day? This can't be undone.")).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/bell-schedules/bs-1`, {
      classPeriods: [expect.objectContaining({ classPeriodName: 'Period 1', periodNumber: 0 })],
    }, quiet))
  })

  it('shows the server message when the periods overlap', async () => {
    mock(apiPatch).mockRejectedValue(conflict('Class periods within this schedule have overlapping times'))
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Period 1' }))
    fireEvent.change(screen.getByLabelText(/End Time/), { target: { value: '11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Class periods within this schedule have overlapping times'))
  })

  it('renames a schedule with only the changed field', async () => {
    mock(apiPatch).mockResolvedValue(schedule())
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Regular Day' }))
    fireEvent.change(screen.getByDisplayValue('Regular Day'), { target: { value: 'Winter Day' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/bell-schedules/bs-1`, { bellScheduleName: 'Winter Day' }, quiet))
  })

  it('deletes a schedule after a confirm, and offers no delete on the default', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    const { unmount } = card()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Regular Day' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/bell-schedules/bs-1`, quiet))

    unmount()
    card(schedule({ isDefault: true }))
    expect(screen.queryByRole('button', { name: 'Delete Regular Day' })).not.toBeInTheDocument()
  })

  it('shows a role message when a write is refused', async () => {
    mock(apiPatch).mockRejectedValue(refusal())
    card()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Regular Day' }))
    fireEvent.change(screen.getByDisplayValue('Regular Day'), { target: { value: 'Winter Day' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your role can't make this change."))
  })

  it('hides the edit actions from a role that cannot edit', () => {
    wrap(<BellScheduleCard schoolId={SCHOOL} schedule={schedule()} calendarSystem="gregorian" canEdit={false} canDelete={false} />)
    expect(screen.queryByRole('button', { name: /Edit|Delete|Add Period/ })).not.toBeInTheDocument()
  })
})

describe('ClassPeriodsPanel', () => {
  const standalone = [
    { periodId: 'p1', schoolId: SCHOOL, tenantId: 't1', classPeriodName: 'Period 1', startTime: '10:00', endTime: '10:45', durationMinutes: 45, sortOrder: 0, periodType: 'instructional', isAcademic: true, createdAt: '', updatedAt: '' },
    { periodId: 'p2', schoolId: SCHOOL, tenantId: 't1', classPeriodName: 'Test Period', startTime: '11:00', endTime: '11:45', durationMinutes: 45, sortOrder: 1, periodType: 'instructional', isAcademic: true, createdAt: '', updatedAt: '' },
  ]

  it('deletes a class period after a confirm', async () => {
    mock(apiGet).mockResolvedValue({ items: standalone, hasMore: false })
    mock(apiDelete).mockResolvedValue(undefined)
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Test Period' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText("Delete Test Period? Classrooms placed in this period lose that time slot. This can't be undone.")).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/class-periods/p2`, quiet))
  })

  it('edits a class period with only the changed fields', async () => {
    mock(apiGet).mockResolvedValue({ items: standalone, hasMore: false })
    mock(apiPatch).mockResolvedValue(standalone[0])
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Period 1' }))
    fireEvent.change(screen.getByLabelText(/Period Name/), { target: { value: 'First' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/class-periods/p1`, { classPeriodName: 'First' }, quiet))
  })

  it('adds a class period with a period set, and shows the set on the row', async () => {
    mock(apiGet).mockResolvedValue({ items: [...standalone, { ...standalone[1], periodId: 'p3', classPeriodName: 'Period 1', periodSet: 'Upper' }], hasMore: false })
    mock(apiPost).mockResolvedValue(standalone[0])
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    expect(await screen.findByText('Upper')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add Period' }))
    fireEvent.change(screen.getByLabelText(/Period Name/), { target: { value: 'Period 1' } })
    fireEvent.change(screen.getByLabelText(/Period set/), { target: { value: ' Lower ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    const [url, body] = mock(apiPost).mock.calls[0]
    expect(url).toBe(`/schools/${SCHOOL}/class-periods`)
    expect(body).toMatchObject({ classPeriodName: 'Period 1', periodSet: 'Lower' })
  })

  it('leaves the period set out of a create without one', async () => {
    mock(apiGet).mockResolvedValue({ items: standalone, hasMore: false })
    mock(apiPost).mockResolvedValue(standalone[0])
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    fireEvent.click(await screen.findByRole('button', { name: 'Add Period' }))
    fireEvent.change(screen.getByLabelText(/Period Name/), { target: { value: 'Period 3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    expect(mock(apiPost).mock.calls[0][1]).not.toHaveProperty('periodSet')
  })

  it('sends a changed or cleared period set on edit', async () => {
    mock(apiGet).mockResolvedValue({ items: [{ ...standalone[0], periodSet: 'Fri' }], hasMore: false })
    mock(apiPatch).mockResolvedValue(standalone[0])
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Period 1' }))
    expect(screen.getByLabelText(/Period set/)).toHaveValue('Fri')
    fireEvent.change(screen.getByLabelText(/Period set/), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/class-periods/p1`, { periodSet: '' }, quiet))
  })

  it('shows a role message when the list is refused', async () => {
    mock(apiGet).mockRejectedValue(refusal())
    wrap(<ClassPeriodsPanel schoolId={SCHOOL} canCreate canEdit canDelete />)

    expect(await screen.findByText("Your role can't view class periods.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Period' })).not.toBeInTheDocument()
  })
})
