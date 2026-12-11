/**
 * SET-A9 over MSW: the 100-day cap, the bell filter by effective dates, the bulk-update body for
 * set and clear, the updated/skipped copy, the whole-request 404, and the permission gate.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../test-utils/mocks/server'
import { calendarKeys } from '@/hooks/useCalendar'
import { shiftProfileKeys, timetableKeys } from '@/lib/scheduling/keys'
import { DateRangeBellSheet, type DateRangeBellSheetProps } from '../DateRangeBellSheet'
import { rangeDays } from '../useApplyBellToDates'

const SCHOOL = 'school-hill'

const bell = (bellScheduleId: string, bellScheduleName: string, effectiveDate: string, extra: object = {}) => ({
  tenantId: 't1',
  schoolId: SCHOOL,
  bellScheduleId,
  bellScheduleName,
  dayType: 'regular',
  effectiveDate,
  isDefault: false,
  isActive: true,
  classPeriods: [],
  startTime: '09:00',
  endTime: '13:00',
  totalInstructionalTime: 160,
  periodCount: 4,
  instructionalPeriodCount: 4,
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const BELLS = [
  bell('b-exam', 'Exam day', '2026-01-01'),
  bell('b-half', 'Half day', '2026-01-01', { endDate: '2026-07-20' }),
  bell('b-late', 'Late bell', '2026-07-12'),
  bell('b-off', 'Old bell', '2026-01-01', { isActive: false }),
]

let posted: unknown[]
let reply: () => Response

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  posted = []
  reply = () => HttpResponse.json({ updated: 12, skipped: 2 })
  server.use(
    http.get('*/schools/:sid/bell-schedules', () => HttpResponse.json({ items: BELLS, hasMore: false })),
    http.post('*/schools/:sid/calendar-dates/bulk-update', async ({ request }) => {
      posted.push(await request.json())
      return reply()
    }),
  )
})

afterEach(cleanup)

function renderSheet(props: Partial<DateRangeBellSheetProps> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const invalidate = vi.spyOn(qc, 'invalidateQueries')
  const reset = vi.spyOn(qc, 'resetQueries')
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={qc}>
      <DateRangeBellSheet open onClose={onClose} schoolId={SCHOOL} allowed from="2026-07-10" to="2026-07-25" {...props} />
    </QueryClientProvider>,
  )
  return { invalidate, reset, onClose }
}

const save = () => screen.getByRole('button', { name: 'Save' })

describe('DateRangeBellSheet', () => {
  it('counts the days inclusively', () => {
    expect(rangeDays('2026-07-10', '2026-07-10')).toBe(1)
    expect(rangeDays('2026-07-10', '2026-07-25')).toBe(16)
    expect(rangeDays('2026-07-25', '2026-07-10')).toBe(0)
    expect(rangeDays('', '2026-07-10')).toBe(0)
  })

  it('renders nothing and reads nothing without permission', async () => {
    const seen = vi.fn()
    server.events.on('request:start', seen)
    renderSheet({ allowed: false })
    expect(screen.queryByRole('dialog')).toBeNull()
    await new Promise((r) => setTimeout(r, 20))
    expect(seen).not.toHaveBeenCalled()
    server.events.removeAllListeners()
  })

  it('says how many days are picked, and refuses more than 100', async () => {
    renderSheet({ bellScheduleId: 'b-exam' })
    expect(await screen.findByText('16 days picked')).toBeInTheDocument()
    cleanup()

    renderSheet({ bellScheduleId: 'b-exam', from: '2026-04-02', to: '2026-07-10' })
    expect(await screen.findByText('100 days picked')).toBeInTheDocument()
    await screen.findByRole('radio', { name: /Exam day/ })
    expect(save()).toBeEnabled()
    cleanup()

    renderSheet({ bellScheduleId: 'b-exam', from: '2026-04-01', to: '2026-07-10' })
    expect(await screen.findByText('Pick 100 days or fewer. This range has 101 days.')).toBeInTheDocument()
    expect(save()).toBeDisabled()
    expect(save()).toHaveAccessibleDescription('Pick 100 days or fewer. This range has 101 days.')
  })

  it('offers only active bells in effect on every picked day', async () => {
    renderSheet()
    await screen.findByRole('radio', { name: /Exam day/ })
    const names = screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)
    expect(names.some((n) => n?.includes('Exam day'))).toBe(true)
    expect(names.some((n) => n?.includes('Half day'))).toBe(false)
    expect(names.some((n) => n?.includes('Late bell'))).toBe(false)
    expect(names.some((n) => n?.includes('Old bell'))).toBe(false)
    expect(screen.getByRole('radio', { name: /Clear the bell/ })).toBeInTheDocument()
    expect(screen.getByText('9:00 – 13:00 · 4 periods')).toBeInTheDocument()
    cleanup()

    renderSheet({ from: '2026-07-12', to: '2026-07-20' })
    expect(await screen.findByRole('radio', { name: /Half day/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Late bell/ })).toBeInTheDocument()
  })

  it('sets the bell on the range, says what was set and skipped, and refreshes the day and the timetable', async () => {
    const user = userEvent.setup()
    const { invalidate, reset } = renderSheet()
    expect(save()).toBeDisabled()
    await user.click(await screen.findByRole('radio', { name: /Exam day/ }))
    await user.click(save())

    expect(await screen.findByText('12 days set · 2 skipped (no school-day row)')).toBeInTheDocument()
    expect(posted).toEqual([{ from: '2026-07-10', to: '2026-07-25', updates: { bellScheduleId: 'b-exam' } }])
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: calendarKeys.all }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: shiftProfileKeys.school(SCHOOL) })
    expect(reset).toHaveBeenCalledWith({ queryKey: timetableKeys.school(SCHOOL) })
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })

  it('clears the dates’ own bell with null', async () => {
    const user = userEvent.setup()
    reply = () => HttpResponse.json({ updated: 1, skipped: 0 })
    renderSheet({ bellScheduleId: null })
    await screen.findByRole('radio', { name: /Exam day/ })
    expect(screen.getByRole('radio', { name: /Clear the bell/ })).toBeChecked()
    await user.click(save())

    expect(await screen.findByText('1 day cleared')).toBeInTheDocument()
    expect(posted).toEqual([{ from: '2026-07-10', to: '2026-07-25', updates: { bellScheduleId: null } }])
  })

  it('a 404 BELL_SCHEDULE_NOT_FOUND says nothing changed', async () => {
    const user = userEvent.setup()
    reply = () => HttpResponse.json({ statusCode: 404, code: 'BELL_SCHEDULE_NOT_FOUND', message: 'Bell schedule not found' }, { status: 404 })
    const { invalidate } = renderSheet({ bellScheduleId: 'b-exam' })
    await screen.findByRole('radio', { name: /Exam day/ })
    await user.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed. This bell no longer exists. Refresh the page.')
    expect(invalidate).not.toHaveBeenCalled()
    expect(save()).toBeEnabled()
  })

  it('any other refusal goes through the scheduling messages', async () => {
    const user = userEvent.setup()
    reply = () => HttpResponse.json({ statusCode: 403, message: 'Forbidden' }, { status: 403 })
    renderSheet({ bellScheduleId: 'b-exam' })
    await screen.findByRole('radio', { name: /Exam day/ })
    await user.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission to do this.')
  })
})
