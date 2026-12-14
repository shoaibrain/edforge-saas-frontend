import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const svc = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }))
vi.mock('@/services/day-routine.service', async (orig) => ({
  ...(await orig<object>()),
  getDayRoutines: svc.list,
  createDayRoutine: svc.create,
  updateDayRoutine: vi.fn(),
  deleteDayRoutine: vi.fn(),
}))
vi.mock('@/lib/shell-context', () => ({ useSettings: () => ({ calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }) }))

import { RoutinesCard } from '../RoutinesCard'

beforeAll(async () => {
  await initI18n('en')
})

const wrap = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <RoutinesCard schoolId="s1" canCreate canEdit canDelete today="2026-12-14" />
  </QueryClientProvider>
)

describe('RoutinesCard', () => {
  it('lists routines and says the server refusal for overlapping blocks', async () => {
    svc.list.mockResolvedValue([{ routineId: 'r1', schoolId: 's1', name: 'Hostel day', scope: 'hostel', effectiveDate: '2026-12-01', blocks: [{ name: 'Wake', startTime: '05:00', endTime: '05:30', kind: 'wake' }] }])
    svc.create.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'ROUTINE_BLOCKS_OVERLAP' } } })
    const user = userEvent.setup()
    render(wrap())
    expect(await screen.findByText('Hostel day')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Add routine/ }))
    await user.type(screen.getByLabelText('Name'), 'Evening')
    await user.type(screen.getByLabelText('Block name'), 'Study')
    await user.type(screen.getByLabelText('Starts'), '19:00')
    await user.type(screen.getByLabelText('Ends'), '20:00')
    await user.click(screen.getByRole('button', { name: 'Save routine' }))
    await waitFor(() => expect(svc.create).toHaveBeenCalled())
    expect(await screen.findByText(/overlaps another/)).toBeTruthy()
  })
})
