/** The checker's register: what waits, a failed read never passing as checked, and approving every part of a paper. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ExamStageRead } from '../../../../hooks/useExamStage'
import { classPapers } from '../../../../lib/exams/stage'
import { CheckScores } from '../CheckScores'

const changes = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const move = vi.hoisted(() => vi.fn(async () => ({})))
const remind = vi.hoisted(() => vi.fn())
vi.mock('../../../../hooks/useExams', () => ({ useTransitionExamStatus: () => ({ mutate: vi.fn(), isPending: false }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({
  useScoreChanges: () => changes.current,
  useDecideScoreChange: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useMoveScoreSheet: () => ({ mutateAsync: move }),
  useRemindScoresDue: () => ({ mutate: remind, isPending: false, isError: false }),
}))
vi.mock('@edforge/api-client/features', async (original) => ({ ...(await original<object>()), useFeature: (key: string) => key === 'acadApprovalsInbox' }))
vi.mock('@edforge/date-utils', async (original) => ({ ...(await original<object>()), useSchoolSettings: () => ({ timezone: 'UTC' }) }))

const sheet = (sectionName: string, courseName: string, state: string, entered: number, part = 'whole') => ({
  examCourseId: courseName,
  sectionId: sectionName,
  sectionName,
  courseName,
  part,
  partLabel: part === 'whole' ? undefined : part,
  state,
  version: 2,
  allowed: state === 'submitted' ? ['check', 'return'] : [],
  progress: { students: 18, entered, missing: 18 - entered, notTaking: 0, outOfRange: 0 },
  history: [],
})
const papers = classPapers([sheet('8A', 'Math', 'submitted', 17, 'Theory'), sheet('8A', 'Math', 'submitted', 17, 'Practical'), sheet('8A', 'English', 'checked', 18), sheet('9A', 'Math', 'entering', 0)] as never)

const read = {
  sheetOrder: ['English', 'Math', 'Science'],
  ctx: { schoolId: 's', lang: 'en', perms: { view: true, transition: true }, gradeOrder: ['8', '9'], gradeLabel: (g: string) => `Grade ${g}` },
  exam: { examId: 'e1', examName: 'Unit test 2', status: 'in_progress', gradeLevels: ['8', '9'] },
  on: true,
  readAt: 0,
  papers,
  loading: false,
  error: null,
  denied: false,
  reload: vi.fn(),
} as unknown as ExamStageRead

describe('CheckScores', () => {
  beforeEach(() => {
    changes.current = { state: 'success', data: { items: [] }, refetch: vi.fn() }
    move.mockClear()
  })

  it('counts what waits and offers each sent paper for checking', () => {
    render(<CheckScores read={read} examId="e1" />)
    expect(screen.getByText(/1 paper waits for you to check\. 1 of 3 are checked,/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check Math 8A' })).toBeInTheDocument()
    expect(screen.getByText('Not started')).toBeInTheDocument()
  })

  it('names who has not started, and puts the subjects in the order the exam lists them', () => {
    const named = classPapers([{ ...sheet('9A', 'Math', 'entering', 0), teachers: [{ staffId: 't1', name: 'Dana Reed' }] }, sheet('9A', 'English', 'checked', 18)] as never)
    render(<CheckScores read={{ ...read, papers: named }} examId="e1" />)
    expect(screen.getByText("Dana Reed hasn't started Math in 9A.")).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Class', 'English', 'Math'])
  })

  it('opens the other papers of a class from its row on a phone', () => {
    const wide = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia
    try {
      render(<CheckScores read={read} examId="e1" />)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /^8A/ }))
      expect(screen.getByRole('dialog', { name: 'Papers of 8A' })).toHaveTextContent('English')
    } finally {
      window.matchMedia = wide
    }
  })

  it('shows no register when the change requests could not be read', () => {
    changes.current = { state: 'failed', refetch: vi.fn() }
    render(<CheckScores read={read} examId="e1" />)
    expect(screen.getByText("The scores couldn't open")).toBeInTheDocument()
    expect(screen.queryByText(/waits for you/)).not.toBeInTheDocument()
  })

  it('approves every part of the paper at the version read', async () => {
    render(<CheckScores read={read} examId="e1" paper="Math" section="8A" />)
    fireEvent.click(screen.getByRole('button', { name: 'Approve 17 scores' }))
    await waitFor(() => expect(move).toHaveBeenCalledTimes(2))
    expect(move).toHaveBeenCalledWith({ action: 'check', examCourseId: 'Math', sectionId: '8A', part: 'Practical', expectedVersion: 2 })
  })

  it('says who entered each part of a sent paper, by the name the server sends', () => {
    const named = classPapers([{ ...sheet('8A', 'Math', 'submitted', 17, 'Theory'), submittedByName: 'Dana Reed', submittedAt: '2027-02-09T15:12:00Z' }] as never)
    render(<CheckScores read={{ ...read, papers: named }} examId="e1" paper="Math" section="8A" />)
    expect(screen.getByText('Who entered what')).toBeInTheDocument()
    expect(screen.getByText(/Theory by Dana Reed · sent Feb 9/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send back to Dana Reed' })).toBeInTheDocument()
  })

  it('opens a paper in any state, and locks a checked one only after asking', async () => {
    const view = render(<CheckScores read={read} examId="e1" />)
    expect(screen.getByRole('button', { name: 'Open Math 9A, Not started' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open English 8A, Checked' })).toBeInTheDocument()
    view.unmount()
    const lockable = { ...read, papers: classPapers([{ ...sheet('8A', 'English', 'checked', 18), allowed: ['lock'] }] as never) }
    render(<CheckScores read={lockable} examId="e1" paper="English" section="8A" />)
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }))
    expect(move).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: 'Lock' }).at(-1)!)
    await waitFor(() => expect(move).toHaveBeenCalledWith({ action: 'lock', examCourseId: 'English', sectionId: '8A', part: 'whole', expectedVersion: 2 }))
  })
})

describe('CloseScoring', () => {
  beforeEach(() => {
    changes.current = { state: 'success', data: { items: [] }, refetch: vi.fn() }
  })

  it('is offered to those who check, under the register, once no paper waits to be checked', () => {
    const view = render(<CheckScores read={read} examId="e1" />)
    expect(screen.queryByRole('button', { name: 'Close scoring' })).not.toBeInTheDocument()
    view.unmount()
    render(<CheckScores read={{ ...read, papers: papers.filter((p) => p.stage !== 'submitted') }} examId="e1" />)
    expect(screen.getByRole('button', { name: 'Close scoring' })).toBeInTheDocument()
  })

  it('offers to draw the results once every paper is locked', () => {
    const locked = classPapers([sheet('8A', 'English', 'locked', 18)] as never)
    render(<CheckScores read={{ ...read, papers: locked }} examId="e1" />)
    expect(screen.getByText('Every paper is checked and locked')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Draw the results' })).toBeInTheDocument()
  })
})

describe('Remind', () => {
  const named = classPapers([{ ...sheet('9A', 'Math', 'entering', 0), teachers: [{ staffId: 't1', name: 'Dana Reed' }] }] as never)

  it('reminds the teacher of the classes not started', () => {
    changes.current = { state: 'success', data: { items: [] }, refetch: vi.fn() }
    render(<CheckScores read={{ ...read, papers: named }} examId="e1" />)
    fireEvent.click(screen.getByRole('button', { name: 'Remind Dana' }))
    expect(remind).toHaveBeenCalledWith({ examId: 'e1', academicYearId: undefined, sectionIds: ['9A'] })
  })
})

describe('offline', () => {
  const off = () => vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)

  it("turns the paper's buttons off and says why", () => {
    const spy = off()
    try {
      render(<CheckScores read={read} examId="e1" paper="Math" section="8A" />)
      expect(screen.getByRole('button', { name: 'Approve 17 scores' })).toBeDisabled()
      expect(screen.getByRole('button', { name: /^Send back/ })).toBeDisabled()
      expect(screen.getByText(/No internet/)).toBeInTheDocument()
    } finally {
      spy.mockRestore()
    }
  })

  it('still opens a change to read it, with approve and decline off', () => {
    const spy = off()
    try {
      changes.current = { state: 'success', data: { items: [{ requestId: 'r1', examCourseId: 'Math', sectionIds: [], studentId: 'x', reason: 'Added wrong', requestedAt: '2027-02-09T10:05:00Z', version: 1, current: { rawScore: 41 }, proposed: { rawScore: 46 } }] }, refetch: vi.fn() }
      render(
        <QueryClientProvider client={new QueryClient()}>
          <CheckScores read={read} examId="e1" />
        </QueryClientProvider>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Look at the change' }))
      expect(screen.getByRole('button', { name: 'Approve 46' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Decline with a note' })).toBeDisabled()
    } finally {
      spy.mockRestore()
    }
  })
})
