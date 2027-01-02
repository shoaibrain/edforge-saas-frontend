/** Results: publishing is offered only with the right to publish report cards, and a failed read never passes as none. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ExamStageRead } from '../../../../hooks/useExamStage'
import { ResultsStage } from '../ResultsStage'

const cards = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const phone = vi.hoisted(() => ({ current: false }))
const navigate = vi.hoisted(() => vi.fn())
const run = vi.hoisted(() => vi.fn(async () => ({ ok: true, done: 1, total: 1 })))
vi.mock('../../../../hooks/useReportCardLetterhead', () => ({ useReportCardLetterhead: () => undefined }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => phone.current }))
vi.mock('../../../../hooks/useResultCards', () => ({ useAllResultCards: () => cards.current }))
vi.mock('../../../../hooks/usePublishExam', () => ({ publishRefusal: () => null, usePublishExam: () => ({ run, reset: vi.fn(), running: false, failed: false, done: 0, total: 0, missingRemarks: null, missingMarks: null, held: null, excluded: [] }) }))
const classes = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../../../../hooks/useCardClasses', () => ({ useCardClasses: () => classes.current }))
vi.mock('../../../../hooks/useSchool', () => ({ useSchoolProfile: () => ({ data: { name: 'Alder Ridge School' } }) }))
vi.mock('../../detail/ResultCardsTab', () => ({ ResultCardQuickLook: () => null }))

const card = { cardId: 'c1', studentId: 'st1', enrollmentId: 'e1', status: 'draft', studentIdentity: { legalName: 'Ethan Carter', gradeLevel: '8' }, courseScores: [{ courseId: 'm', courseName: 'Math', rawScore: 41, maxMarks: 50, grade: 'B' }] }
const read = (perms: Record<string, boolean>) =>
  ({
    ctx: { schoolId: 's', perms: { view: true, viewCards: true, ...perms }, gradeOrder: ['8'], gradeLabel: (g: string) => `Grade ${g}`, calendar: 'gregorian', lang: 'en', terms: [{ id: 't1', name: 'Fall term', startDate: '2026-08-01', endDate: '2026-12-20' }], today: '2027-02-10' },
    exam: { examId: 'x', schoolId: 's', examName: 'Fall term exams', examType: 'terminal', termId: 't1', status: 'closed', resultGenerationStatus: 'generated', gradeLevels: ['8'] },
    on: true,
    readAt: 0,
    loading: false,
    error: null,
    denied: false,
    reload: vi.fn(),
  }) as unknown as ExamStageRead

describe('ResultsStage', () => {
  beforeEach(() => {
    cards.current = { data: { partial: [card], items: [card], complete: true }, isError: false, isLoading: false, refetch: vi.fn() }
    classes.current = { byStudent: new Map([['st1', { sectionId: 's8b', name: '8 B' }]]), loading: false, failed: false, reload: vi.fn() }
    phone.current = false
  })

  it.each([false, true])('offers publishing only with the right to publish report cards (phone: %s)', (onPhone) => {
    phone.current = onPhone
    const { unmount } = render(<ResultsStage read={read({})} examId="x" />)
    expect(screen.getByText('Ethan Carter')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish to families' })).not.toBeInTheDocument()
    unmount()
    render(<ResultsStage read={read({ publishCards: true })} examId="x" />)
    expect(screen.getByRole('button', { name: 'Publish to families' })).toBeInTheDocument()
  })

  it('stands each class as a stack, named by the term, and keeps the ledger inside the laid-out set', () => {
    render(<ResultsStage read={read({})} examId="x" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Fall term results' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^8 B/ })).toHaveAttribute('aria-current', 'true')
    fireEvent.click(screen.getAllByRole('button', { name: 'Open all 1' })[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Score ledger' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/exams/$examId', params: { examId: 'x' }, search: { tab: 'cards' } })
  })

  it('counts what families have from the cards, not from the exam', () => {
    const two = [{ ...card, status: 'published' }, { ...card, cardId: 'c2', studentId: 'st2' }, { ...card, cardId: 'c3', studentId: 'st3' }]
    cards.current = { ...cards.current, data: { partial: two, items: two, complete: true } }
    classes.current = { byStudent: new Map(two.map((c) => [c.studentId, { sectionId: 's8b', name: '8 B' }])), loading: false, failed: false, reload: vi.fn() }
    const base = read({})
    render(<ResultsStage read={{ ...base, exam: { ...base.exam!, status: 'published' } }} examId="x" />)
    expect(screen.getByRole('button', { name: /^8 B/ })).toHaveTextContent('1 of 3 sent')
    expect(screen.queryByText('3 sent')).not.toBeInTheDocument()
  })

  it('offers no publishing when not every card was read', () => {
    cards.current = { ...cards.current, data: { partial: [card], items: null, complete: false } }
    render(<ResultsStage read={read({ publishCards: true })} examId="x" />)
    expect(screen.queryByRole('button', { name: 'Publish to families' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Only the first 1')
  })

  it('shows no stacks under grade names when the class lists could not be read', () => {
    classes.current = { byStudent: new Map(), loading: false, failed: true, reload: vi.fn() }
    render(<ResultsStage read={read({})} examId="x" />)
    expect(screen.getByText("Results couldn't load")).toBeInTheDocument()
    expect(screen.queryByText('Ethan Carter')).not.toBeInTheDocument()
  })

  const three = (marks: Record<string, unknown>) => {
    const set = [
      { ...card, status: 'published' },
      { ...card, cardId: 'c2', studentId: 'st2', studentIdentity: { legalName: 'Nora Torres', gradeLevel: '8' }, ...marks },
      { ...card, cardId: 'c3', studentId: 'st3' },
    ]
    cards.current = { ...cards.current, data: { partial: set, items: set, complete: true } }
    classes.current = { byStudent: new Map(set.map((c) => [c.studentId, { sectionId: 's8b', name: '8 B' }])), loading: false, failed: false, reload: vi.fn() }
    return set
  }

  it('names who a held publish failed on, and publishes without them after naming them', () => {
    three({ publishError: { code: 'RESULT_PUBLISH_FAILED', at: '2027-01-01T10:00:00Z' } })
    render(<ResultsStage read={read({ publishCards: true })} examId="x" />)
    expect(screen.getByRole('alert')).toHaveTextContent('1 of 2 report cards couldn’t be published, so none went to families.')
    expect(screen.getByRole('region', { name: 'Couldn’t be published' })).toHaveTextContent('8 B · Didn’t save, nothing to fix')
    expect(screen.getByRole('button', { name: /^8 B/ })).toHaveTextContent('1 failed')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(run).toHaveBeenLastCalledWith({ excludeStudentIds: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Publish without them' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Nora Torres in 8 B is left out.')
    fireEvent.click(screen.getByRole('button', { name: 'Publish 1 report card' }))
    expect(run).toHaveBeenLastCalledWith({ excludeStudentIds: ['st2'] })
  })

  it('keeps listing who was left out until theirs is published', () => {
    const set = three({ leftOutAt: '2027-01-01T10:00:00Z' }).map((c) => (c.cardId === 'c3' ? { ...c, status: 'published' } : c))
    cards.current = { ...cards.current, data: { partial: set, items: set, complete: true } }
    const base = read({ publishCards: true })
    render(<ResultsStage read={{ ...base, exam: { ...base.exam!, status: 'published' } }} examId="x" />)
    expect(screen.getByRole('region', { name: 'Not with families yet' })).toHaveTextContent('Nora Torres')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Publish the other 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish 1 report card' }))
    expect(run).toHaveBeenLastCalledWith({ excludeStudentIds: [] })
  })

  it('shows the failed list and its buttons only to those who may publish', () => {
    three({ publishError: { code: 'RESULT_PUBLISH_FAILED', at: '2027-01-01T10:00:00Z' } })
    render(<ResultsStage read={read({})} examId="x" />)
    expect(screen.queryByRole('region', { name: 'Couldn’t be published' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('says the results could not load, not that there are none', () => {
    cards.current = { data: undefined, isError: true, isLoading: false, refetch: vi.fn() }
    render(<ResultsStage read={read({})} examId="x" />)
    expect(screen.getByText("Results couldn't load")).toBeInTheDocument()
    expect(screen.queryByText('No report cards')).not.toBeInTheDocument()
  })
})
