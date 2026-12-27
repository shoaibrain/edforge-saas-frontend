import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CopyOfferings } from '../CopyOfferings'

const state = { on: true, may: true }
const copy = vi.fn(async (_body: unknown) => ({ created: [{ courseId: 'math' }], skipped: [] }))

vi.mock('@edforge/abac', () => ({ usePermission: () => state.may }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => state.on }))
vi.mock('@edforge/api-client/hooks', () => ({ useCopyOfferings: () => ({ mutateAsync: copy }) }))
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'old', startDate: '2025-08-01' }, { yearId: 'new', startDate: '2026-08-01', isCurrent: true }] }),
}))
vi.mock('../../../../lib/api', () => ({
  apiGet: vi.fn(async (_path: string, q: { academicYearId: string }) => ({ items: [{ academicSessionId: `${q.academicYearId}-fall`, sessionName: 'Fall', beginDate: '2026-08-01' }] })),
}))

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CopyOfferings schoolId="sch" grades={['6', '7']} />
    </QueryClientProvider>,
  )

describe('copy from last year', () => {
  beforeEach(() => {
    state.on = true
    state.may = true
    copy.mockClear()
  })

  it.each([['on'], ['may']] as const)('is not offered without %s', (key) => {
    state[key] = false
    show()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('checks every grade first and writes only after that', async () => {
    show()
    fireEvent.click(screen.getByRole('button'))
    const check = await screen.findByRole('button', { name: /check/i })
    await waitFor(() => expect(check).toBeEnabled())
    fireEvent.click(check)
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(2))
    expect(copy.mock.calls.every(([body]) => (body as { dryRun: boolean }).dryRun)).toBe(true)
    const confirm = await screen.findByRole('button', { name: /copy courses/i })
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.click(confirm)
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(4))
    expect(copy.mock.calls[3]![0]).toMatchObject({ fromSessionId: 'old-fall', toSessionId: 'new-fall', gradeLevel: '7', dryRun: false })
  })
})
