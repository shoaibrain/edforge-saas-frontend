import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n, loadNamespaces } from '@edforge/i18n'
import { NewEventSheet } from '../NewEventSheet'

const state = vi.hoisted(() => ({ switches: false }))
const apiPost = vi.hoisted(() => vi.fn(async (_url: string, _body: unknown, _config: unknown) => ({})))
const create = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ apiPost }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => state.switches }))
vi.mock('@edforge/api-client/hooks', () => ({ dayEventKeys: { day: () => ['day'] }, useDayEvents: () => ({ state: 'off' }) }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: () => false }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), useSchoolDate: () => ({ today: '2027-02-10', calendar: 'gregorian' }) }))
vi.mock('../../academics-setup/year/usePlannerData', () => ({
  usePlannerData: () => ({ year: { id: 'y1', name: '2026', status: 'active', startDate: '2026-08-24', endDate: '2027-06-11' }, holidays: [], isLoading: false }),
}))
vi.mock('../../academics-setup/year/holidays', async (orig) => ({ ...(await orig<object>()), useHolidayWrites: () => ({ create: { mutate: create, reset: vi.fn(), isPending: false, error: null } }) }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  await loadNamespaces('calendar')
})
beforeEach(() => {
  vi.clearAllMocks()
  state.switches = false
})

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewEventSheet schoolId="s1" onClose={vi.fn()} />
    </QueryClientProvider>,
  )
const title = () => fireEvent.change(screen.getByRole('textbox', { name: /Title/ }), { target: { value: 'Science fair judging' } })
const add = () => fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }))

describe('New event', () => {
  it('saves through the school year where added events are off, with no field that would be dropped', () => {
    show()
    expect(screen.queryByRole('textbox', { name: /Where/ })).toBeNull()
    title()
    add()
    expect(create).toHaveBeenCalledWith({ name: 'Science fair judging', date: '2027-02-10', descriptor: 'other', eventType: 'school_program' }, expect.anything())
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('asks for both times, then adds one event with them where the switches are on', async () => {
    state.switches = true
    show()
    title()
    add()
    expect(screen.getByRole('alert')).toHaveTextContent('Add a start and an end time.')
    fireEvent.change(screen.getByLabelText(/From/), { target: { value: '12:30' } })
    fireEvent.change(screen.getByLabelText(/Until/), { target: { value: '13:00' } })
    fireEvent.change(screen.getByRole('textbox', { name: /Where/ }), { target: { value: 'Gym' } })
    add()
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    expect(apiPost.mock.calls[0]!.slice(0, 2)).toEqual([
      '/schools/s1/calendar-events',
      { kind: 'school', title: 'Science fair judging', date: '2027-02-10', isAllDay: false, startTime: '12:30', endTime: '13:00', location: 'Gym', audience: 'whole_school' },
    ])
    expect(create).not.toHaveBeenCalled()
  })
})
