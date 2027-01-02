/** An exam's schedule: a column a day, what a new exam asks for, and a failed read never passing as empty. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { fireEvent, render as draw, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import type { ExamStageRead } from '../../../../hooks/useExamStage'
import { examDays } from '../../../../lib/exams/schedule'
import { ScheduleStage } from '../ScheduleStage'

const schedule = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const createExamCourse = vi.hoisted(() => vi.fn(async () => ({})))
const marks = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../../../../hooks/useExamScores', () => ({ useExamScoresAll: () => marks.current }))
vi.mock('../../../../services/academics.service', () => ({ createExamCourse }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../../hooks/useExamSchedule', () => ({ useExamSchedule: () => schedule.current }))
vi.mock('../../../../hooks/useExams', () => ({ useTransitionExamStatus: () => ({ mutate: vi.fn(), isPending: false }), useDeleteExam: () => ({ mutate: vi.fn(), isPending: false }), examKeys: { all: ['exams'] } }))
vi.mock('../../../../hooks/useSections', () => ({ useAllSchoolSections: () => ({ sections: [], isLoading: false, isError: false, retry: vi.fn() }) }))

const paper = (id: string, courseId: string, courseName: string, sittingDate?: string) => ({ examCourseId: id, courseId, courseName, sittingDate, startTime: '13:00', endTime: '15:30' }) as never
const papers = [paper('p1', 'c2', 'Math', '2027-02-16'), paper('p2', 'c1', 'English', '2027-02-12'), paper('p3', 'c3', 'Art')]
const grades = new Map([['c1', ['7']], ['c2', ['6']], ['c3', ['6', '9']]])
const days = examDays(papers, grades, ['6', '7'], ['6', '7', '9'])
const loaded = { papers, days, classes: 2, courseGrades: grades, courses: [], readAt: 0, loading: false, failed: false, reload: vi.fn() }

const read = (perms: Record<string, boolean>, status = 'scheduled') =>
  ({
    ctx: { schoolId: 's', perms: { view: true, ...perms }, terms: [], today: '2027-02-10', calendar: 'gregorian', lang: 'en', gradeOrder: ['6', '7'], gradeLabel: (g: string) => `Grade ${g}`, studentsByGrade: null, policyMissing: false },
    exam: { examId: 'e1', schoolId: 's', examName: 'Winter term exams', status, startDate: '2027-02-12', endDate: '2027-02-22', gradeLevels: ['6', '7'], termId: 't', academicYearId: 'y' },
    loading: false,
    error: null,
    denied: false,
    reload: vi.fn(),
  }) as unknown as ExamStageRead

const render = (page: ReactElement) => draw(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>)

const leader = { edit: true, transition: true, delete: true, enterMarks: true }

describe('examDays', () => {
  it('orders the days, keeps only the grades the exam has, and puts papers with no day last', () => {
    expect(days.map((d) => d.date)).toEqual(['2027-02-12', '2027-02-16', ''])
    expect(days[2]!.papers[0]!.grades).toEqual(['6'])
  })
})

describe('ScheduleStage', () => {
  beforeEach(() => {
    schedule.current = loaded
    marks.current = { isComplete: true, data: { items: [] } }
  })

  it('lays the papers out by day, with the next step and the printed papers for leaders', () => {
    render(<ScheduleStage examId="e1" read={read(leader)} />)
    expect(screen.getByText('Friday')).toBeInTheDocument()
    expect(screen.getByText('English · Grade 7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Print schedule' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Testing tickets' })).toBeInTheDocument()
  })

  it('shows a teacher the schedule with nothing to run', () => {
    render(<ScheduleStage examId="e1" read={read({ enterMarks: true })} />)
    expect(screen.queryByRole('button', { name: 'Print schedule' })).not.toBeInTheDocument()
    expect(screen.getByRole('tablist', { name: 'Exam stage' })).toBeInTheDocument()
  })

  it('leaves the stages out for someone who only reads', () => {
    render(<ScheduleStage examId="e1" read={read({})} />)
    expect(screen.queryByRole('tablist', { name: 'Exam stage' })).not.toBeInTheDocument()
  })

  it('asks for papers on a new exam', () => {
    schedule.current = { ...loaded, papers: [], days: [] }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    expect(screen.getByRole('button', { name: 'Add papers' })).toBeInTheDocument()
  })

  it('adds a paper for every course those grades take, in one tap', async () => {
    const course = (courseId: string, courseName: string, grade: string) => ({ courseId, courseName, gradeLevels: [grade], isActive: true })
    schedule.current = { ...loaded, papers: [], days: [], courses: [course('c1', 'English', '7'), course('c2', 'Math', '6'), course('c9', 'Physics', '9')] }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    expect(screen.getByRole('button', { name: 'Add one paper' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 papers from courses' }))
    await waitFor(() => expect(createExamCourse).toHaveBeenCalledTimes(2))
    expect(createExamCourse).toHaveBeenCalledWith('e1', expect.objectContaining({ schoolId: 's', courseId: 'c1', maxMarks: 100 }))
  })

  it.each([
    ['none', { isComplete: true, data: { items: [] } }, true],
    ['some', { isComplete: true, data: { items: [{}] } }, false],
    ['not read', { isComplete: false }, false],
  ])('offers Delete only where the marks are known to be none: %s', async (_, read_, offered) => {
    marks.current = read_
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }))
    await screen.findByRole('menuitem', { name: 'Edit the exam' })
    expect(screen.queryByRole('menuitem', { name: 'Delete exam…' }) !== null).toBe(offered)
  })

  it('says so when the marks could not be read, and offers no Delete', () => {
    const refetch = vi.fn()
    marks.current = { isComplete: false, isError: true, isPending: false, error: new Error('down'), refetch }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('says so when the papers could not be read, not that there are none', () => {
    schedule.current = { ...loaded, papers: [], days: [], failed: true }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    expect(screen.getByText("The exam couldn't open")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add papers' })).not.toBeInTheDocument()
  })
})
