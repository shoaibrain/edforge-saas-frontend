import { act, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scoreCards } from '../scores'
import { UNDO_MS, useScoreSharing } from '../useScoreSharing'

const api = vi.hoisted(() => ({ items: [] as { assignmentId: string; sharedAt: string }[], put: vi.fn(async () => ({})), del: vi.fn(async () => ({})), toast: vi.fn() }))

vi.mock('../../../../lib/api', () => ({ apiGet: vi.fn(async () => ({ items: api.items })), apiPut: api.put, apiDelete: api.del }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => true }))
vi.mock('@edforge/ui', () => ({ showHigToast: api.toast, useHigLabels: () => ({ undo: 'Undo' }) }))

const mark = (assignmentId: string, earnedPoints: number | undefined, extra: object = {}) => ({ assignmentId, assignmentName: assignmentId, possiblePoints: 20, earnedPoints, gradedAt: `2027-02-0${assignmentId === 'ratios' ? 9 : 2}T08:00:00Z`, ...extra })
const roster = [
  { studentId: 'a', studentName: 'Ada' },
  { studentId: 'b', studentName: 'Ben' },
  { studentId: 'c', studentName: 'Cy' },
]

describe('score cards from the gradebook', () => {
  it('averages what is scored, names who is missing and leaves the excused out', () => {
    const cards = scoreCards(
      [
        { studentId: 'a', assignments: [mark('ratios', 18), mark('fractions', 10)] },
        { studentId: 'b', assignments: [mark('ratios', undefined), mark('fractions', 12)] },
        { studentId: 'c', assignments: [mark('ratios', undefined, { isExcused: true }), mark('fractions', 14)] },
      ],
      roster,
    )
    expect(cards.map((c) => c.assignmentId)).toEqual(['ratios', 'fractions'])
    expect(cards[0]).toMatchObject({ average: 18, total: 2, missing: ['Ben'], previous: { name: 'fractions', average: 12 } })
  })

  it('draws no card for an assessment nobody has a score on', () => {
    expect(scoreCards([{ studentId: 'a', assignments: [mark('ratios', undefined)] }], roster)).toEqual([])
  })
})

let sharing: ReturnType<typeof useScoreSharing>
function Probe() {
  sharing = useScoreSharing('sch', 'sec', { shared: 'Shared', stopped: 'Stopped' })
  return <p>{sharing.ready ? sharing.stateOf('t1').kind + (sharing.stateOf('t1').failed ? ' failed' : '') : 'loading'}</p>
}
const page = async () => {
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <Probe />
    </QueryClientProvider>,
  )
  await act(() => vi.advanceTimersByTimeAsync(10))
  return view
}
const wait = () => act(() => vi.advanceTimersByTimeAsync(UNDO_MS + 10))
const undo = () => act(async () => (api.toast.mock.lastCall![0] as { onUndo: () => void }).onUndo())

describe('sharing a test', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.items = []
    api.put.mockReset().mockResolvedValue({})
    api.del.mockReset().mockResolvedValue({})
  })
  afterEach(() => vi.useRealTimers())

  it('shows shared at once and writes when the Undo window closes', async () => {
    await page()
    act(() => sharing.set('t1', true))
    expect(screen.getByText('shared')).toBeInTheDocument()
    expect(api.put).not.toHaveBeenCalled()
    await wait()
    expect(api.put).toHaveBeenCalledWith('/academics/grades/section/sec/shares/t1?schoolId=sch')
  })

  it('writes nothing when undone, so a first shared date is kept', async () => {
    api.items = [{ assignmentId: 't1', sharedAt: '2027-02-09T10:00:00Z' }]
    await page()
    act(() => sharing.set('t1', false))
    await undo()
    await wait()
    expect(screen.getByText('shared')).toBeInTheDocument()
    expect(api.del).not.toHaveBeenCalled()
    expect(api.put).not.toHaveBeenCalled()
  })

  it('says it was not shared when the write fails', async () => {
    api.put.mockRejectedValue(new Error('offline'))
    await page()
    act(() => sharing.set('t1', true))
    await wait()
    expect(screen.getByText('staff failed')).toBeInTheDocument()
  })

  it('writes what is still held when the page is left', async () => {
    const view = await page()
    act(() => sharing.set('t1', true))
    view.unmount()
    expect(api.put).toHaveBeenCalledTimes(1)
  })
})
