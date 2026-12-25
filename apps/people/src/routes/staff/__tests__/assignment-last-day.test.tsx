/**
 * A staff assignment holds through its end date: the end date is the last day,
 * a calendar day on the school's clock. One that was ended (status) is ended.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StaffAssignmentResponseDto } from '@aibrains/shared-types'

vi.mock('@edforge/i18n', async (orig) => ({
  ...(await orig<object>()),
  useTranslation: () => ({ t: (k: string, o?: { value?: string }) => o?.value ?? k, i18n: { language: 'en' } }),
}))
// One object: the hook reads it as a store snapshot, which must not change between reads.
const context = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }))
vi.mock('@edforge/config/school-context-channel', async (orig) => ({
  ...(await orig<object>()),
  getSchoolContext: () => context,
  onSchoolChange: () => () => {},
}))
vi.mock('../../../hooks', async (orig) => ({
  ...(await orig<object>()),
  useRemoveAssignment: () => ({ mutateAsync: vi.fn() }),
}))

import { AssignmentsTab } from '../detail'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const assignment = (over: Partial<StaffAssignmentResponseDto>) =>
  ({ assignmentId: 'a1', staffId: 's1', schoolId: 'sch', role: 'teacher', beginDate: '2026-01-01', assignmentStatus: 'active', isPrimary: false, fullTimeEquivalency: 0.5, ...over }) as StaffAssignmentResponseDto

/** Renders one assignment at `instant` and says whether the page calls it ended, and what FTE it counts. */
function shown(instant: string, over: Partial<StaffAssignmentResponseDto>) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(instant))
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <AssignmentsTab assignments={[assignment(over)]} isLoading={false} staffId="s1" schoolMap={new Map([['sch', 'Test School']])}
        sections={[]} teaching={{ classrooms: [] } as never} schoolId="sch" schoolDays={[0, 1, 2, 3, 4, 5]} />
    </QueryClientProvider>,
  )
  return { ended: screen.queryByText('assignments.ended') !== null, countsFte: within(container).queryAllByText('0.50').length > 1 }
}

describe("a staff assignment's end date is its last day, on the school's clock", () => {
  // 11:45 in Kathmandu on 25 December.
  const midDay = '2026-12-25T06:00:00Z'
  // 01:45 in Kathmandu on 26 December, still 25 December in UTC.
  const afterMidnight = '2026-12-25T20:00:00Z'

  it('the day before the last day: not ended', () => {
    expect(shown(midDay, { endDate: '2026-12-26' })).toEqual({ ended: false, countsFte: true })
  })
  it('on the last day: not ended', () => {
    expect(shown(midDay, { endDate: '2026-12-25' })).toEqual({ ended: false, countsFte: true })
  })
  it('the day after the last day: ended', () => {
    expect(shown(midDay, { endDate: '2026-12-24' })).toEqual({ ended: true, countsFte: false })
  })
  it("the day turns at the school's midnight, not UTC's", () => {
    expect(shown(afterMidnight, { endDate: '2026-12-25' })).toEqual({ ended: true, countsFte: false })
  })
  it('one ended today (as the remove button ends it) is ended', () => {
    expect(shown(midDay, { assignmentStatus: 'ended', endDate: '2026-12-25' })).toEqual({ ended: true, countsFte: false })
  })
  it('ended with a later last day: runs until that day passes', () => {
    expect(shown(midDay, { assignmentStatus: 'ended', endDate: '2026-12-31' })).toEqual({ ended: false, countsFte: true })
  })
  it('no end date: not ended', () => {
    expect(shown(midDay, {})).toEqual({ ended: false, countsFte: true })
  })
})
