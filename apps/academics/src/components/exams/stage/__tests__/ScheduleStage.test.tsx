/** An exam's schedule: a column a day, what a new exam asks for, and a failed read never passing as empty. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ExamStageRead } from '../../../../hooks/useExamStage'
import { examDays } from '../../../../lib/exams/schedule'
import { ScheduleStage } from '../ScheduleStage'

const schedule = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../../hooks/useExamSchedule', () => ({ useExamSchedule: () => schedule.current }))
vi.mock('../../../../hooks/useExams', () => ({ useTransitionExamStatus: () => ({ mutate: vi.fn(), isPending: false }), useDeleteExam: () => ({ mutate: vi.fn(), isPending: false }) }))
vi.mock('../../../../hooks/useSections', () => ({ useAllSchoolSections: () => ({ sections: [], isLoading: false, isError: false, retry: vi.fn() }) }))

const paper = (id: string, courseId: string, courseName: string, sittingDate?: string) => ({ examCourseId: id, courseId, courseName, sittingDate, startTime: '13:00', endTime: '15:30' }) as never
const papers = [paper('p1', 'c2', 'Math', '2027-02-16'), paper('p2', 'c1', 'English', '2027-02-12'), paper('p3', 'c3', 'Art')]
const grades = new Map([['c1', ['7']], ['c2', ['6']], ['c3', ['6', '9']]])
const days = examDays(papers, grades, ['6', '7'], ['6', '7', '9'])
const loaded = { papers, days, classes: 2, courseGrades: grades, loading: false, failed: false, reload: vi.fn() }

const read = (perms: Record<string, boolean>, status = 'scheduled') =>
  ({
    ctx: { schoolId: 's', perms: { view: true, ...perms }, terms: [], today: '2027-02-10', calendar: 'gregorian', lang: 'en', gradeOrder: ['6', '7'], gradeLabel: (g: string) => `Grade ${g}`, studentsByGrade: null, policyMissing: false },
    exam: { examId: 'e1', schoolId: 's', examName: 'Winter term exams', status, startDate: '2027-02-12', endDate: '2027-02-22', gradeLevels: ['6', '7'], termId: 't', academicYearId: 'y' },
    loading: false,
    error: null,
    denied: false,
    reload: vi.fn(),
  }) as unknown as ExamStageRead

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
    expect(screen.getByRole('radiogroup', { name: 'Exam stage' })).toBeInTheDocument()
  })

  it('leaves the stages out for someone who only reads', () => {
    render(<ScheduleStage examId="e1" read={read({})} />)
    expect(screen.queryByRole('radiogroup', { name: 'Exam stage' })).not.toBeInTheDocument()
  })

  it('asks for papers on a new exam', () => {
    schedule.current = { ...loaded, papers: [], days: [] }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    expect(screen.getByRole('button', { name: 'Add papers' })).toBeInTheDocument()
  })

  it('says so when the papers could not be read, not that there are none', () => {
    schedule.current = { ...loaded, papers: [], days: [], failed: true }
    render(<ScheduleStage examId="e1" read={read(leader, 'draft')} />)
    expect(screen.getByText("The exam couldn't open")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add papers' })).not.toBeInTheDocument()
  })
})
