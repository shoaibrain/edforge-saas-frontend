/// <reference types="@testing-library/jest-dom" />
/**
 * Unfinalize a term and edit or delete an assessment, mocked at the API
 * boundary: the exact request each sends, and each refusal in plain words
 * from a real error envelope.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { ProgressColumn } from '../../../../lib/progress'
import { UnfinalizeDialog } from '../UnfinalizeDialog'
import { AssessmentMenu } from '../AssessmentActions'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiDelete, apiPatch, apiPost } from '../../../../lib/api'

const post = apiPost as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>
const del = apiDelete as unknown as ReturnType<typeof vi.fn>

const SCHOOL = 'sch-1'
const REF = { schoolId: SCHOOL, sectionId: 'sec-1', courseId: 'c-1', termId: 't-1' }
const names: Record<string, string> = { s1: 'Aafrin Khatun', s2: 'Bikash Gurung' }
const nameOf = (id: string) => names[id] ?? id
const refused = (status: number, body: Record<string, unknown>) =>
  Object.assign(new Error(String(body.message)), {
    response: { status, data: { statusCode: status, errorCode: status === 409 ? 'CONFLICT' : 'BAD_REQUEST', timestamp: '2026-11-24T00:00:00Z', requestId: 'r', path: '/academics/grades', ...body } },
  })

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{ui}</QueryClientProvider>)

function Unfinalize({ onClose }: { onClose: () => void }) {
  const { t } = useAcademicsI18n()
  return <UnfinalizeDialog sectionId="sec-1" schoolId={SCHOOL} termId="t-1" termName="First term" classroomName="Grade 5 B" finalized={3} nameOf={nameOf} onClose={onClose} t={t} />
}

const quiz: ProgressColumn = { id: 'q1', name: 'Quiz 1', possible: 20, date: '2026-05-01', linked: false }

function Menu() {
  const { t } = useAcademicsI18n()
  return <AssessmentMenu column={quiz} at={REF} marked={2} nameOf={nameOf} t={t} />
}

beforeEach(() => vi.clearAllMocks())

describe('UnfinalizeDialog', () => {
  it('says what reopens, needs a reason, then reopens the classroom term with it', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    post.mockResolvedValue({ unfinalized: 3, notFinal: 0, errors: [] })
    wrap(<Unfinalize onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'Unfinalize First term?' })).toBeInTheDocument()
    expect(screen.getByText('Reopens 3 finalized grades in Grade 5 B.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unfinalize First term' }))
    expect(screen.getByText('Give a reason.')).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()

    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'A mark was entered wrong')
    await user.click(screen.getByRole('button', { name: 'Unfinalize First term' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(post).toHaveBeenCalledWith('/academics/grades/unfinalize/bulk', { sectionId: 'sec-1', termId: 't-1', schoolId: SCHOOL, reason: 'A mark was entered wrong' })
    expect(toast.success).toHaveBeenCalledWith('Reopened First term for 3 students')
  })

  it('names the grades that changed meanwhile', async () => {
    const user = userEvent.setup()
    post.mockResolvedValue({ unfinalized: 2, notFinal: 0, errors: [{ studentId: 's2', courseId: 'c-1', error: 'The grade changed since it was read; retry.' }] })
    wrap(<Unfinalize onClose={vi.fn()} />)
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Fix')
    await user.click(screen.getByRole('button', { name: 'Unfinalize First term' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Reopened First term for 2 students, not for all', { description: 'Not reopened: Bikash Gurung. Their grades changed meanwhile; try again.' }))
  })

  it('shows a closed classroom refusal in place and stays open', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    post.mockRejectedValue(refused(409, { code: 'SECTION_CLOSED', message: 'This classroom is closed; reopen it to make changes.', meta: { sectionId: 'sec-1' } }))
    wrap(<Unfinalize onClose={onClose} />)
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Fix')
    await user.click(screen.getByRole('button', { name: 'Unfinalize First term' }))
    expect(await screen.findByText('This classroom is closed. Reopen it to make changes.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('AssessmentMenu', () => {
  it('Edit renames the assessment with only the changed field and the classroom term', async () => {
    const user = userEvent.setup()
    patch.mockResolvedValue({ assignmentId: 'q1', changed: 2, errors: [] })
    wrap(<Menu />)
    await user.click(screen.getByRole('button', { name: 'Actions for Quiz 1' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit…' }))
    const name = screen.getByRole('textbox', { name: /Name/ })
    await user.clear(name)
    await user.type(name, 'Unit test 1')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/academics/grades/assessments/q1', { ...REF, assignmentName: 'Unit test 1' }))
    expect(toast.success).toHaveBeenCalledWith('Saved Unit test 1')
  })

  it('Edit shows marks above the new points under the points, by name', async () => {
    const user = userEvent.setup()
    patch.mockRejectedValue(refused(400, { code: 'ASSESSMENT_POINTS_BELOW_MARK', message: 'Some saved marks are higher than the new points.', meta: { assignmentId: 'q1', studentIds: ['s1'] } }))
    wrap(<Menu />)
    await user.click(screen.getByRole('button', { name: 'Actions for Quiz 1' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit…' }))
    const points = screen.getByRole('textbox', { name: /Out of/ })
    await user.clear(points)
    await user.type(points, '10')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Saved marks are higher than the new points for Aafrin Khatun. Lower those marks first, or keep the points higher.')).toBeInTheDocument()
    expect(patch).toHaveBeenCalledWith('/academics/grades/assessments/q1', { ...REF, possiblePoints: 10 })
  })

  it('Delete asks first, then deletes it for the classroom term', async () => {
    const user = userEvent.setup()
    del.mockResolvedValue({ assignmentId: 'q1', changed: 2, errors: [] })
    wrap(<Menu />)
    await user.click(screen.getByRole('button', { name: 'Actions for Quiz 1' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }))
    expect(screen.getByRole('dialog', { name: 'Delete Quiz 1?' })).toHaveTextContent("Deletes it with its 2 saved marks in this classroom's term.")
    expect(del).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete assessment' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith(`/academics/grades/assessments/q1?schoolId=${SCHOOL}&sectionId=sec-1&courseId=c-1&termId=t-1`))
    expect(toast.success).toHaveBeenCalledWith('Deleted Quiz 1')
  })

  it('Delete words a finalized term in place', async () => {
    const user = userEvent.setup()
    del.mockRejectedValue(refused(409, { code: 'TERM_FINALIZED', message: 'This term is finalized for the classroom; reopen it to make changes.', meta: { sectionId: 'sec-1', courseId: 'c-1', termId: 't-1' } }))
    wrap(<Menu />)
    await user.click(screen.getByRole('button', { name: 'Actions for Quiz 1' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }))
    await user.click(screen.getByRole('button', { name: 'Delete assessment' }))
    expect(await screen.findByText('This term is finalized for this classroom. Unfinalize it first to make changes.')).toBeInTheDocument()
  })

  it('an assessment already gone closes the dialog with a toast', async () => {
    const user = userEvent.setup()
    del.mockRejectedValue(refused(404, { code: 'ASSESSMENT_NOT_FOUND', message: 'No grade in this classroom term holds the assessment.', meta: { assignmentId: 'q1' } }))
    wrap(<Menu />)
    await user.click(screen.getByRole('button', { name: 'Actions for Quiz 1' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }))
    await user.click(screen.getByRole('button', { name: 'Delete assessment' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This assessment is no longer there; it may have just been deleted. The marks are refreshed.'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
