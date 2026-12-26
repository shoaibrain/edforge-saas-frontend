/// <reference types="@testing-library/jest-dom" />
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import { ExamFormPage } from '../ExamFormPage'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useBlocker: () => ({ status: 'idle' }), Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
vi.mock('@tanstack/react-query', async (importOriginal) => ({ ...(await importOriginal<object>()), useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('../../../../hooks/useCourses', () => ({ useAllSchoolCourses: () => ({ courses: [], isLoading: false, isError: false, retry: vi.fn() }) }))
vi.mock('../../../../hooks/useDayStatus', () => ({ useSchoolCalendarRange: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useExams', () => ({ examKeys: { all: ['exams'] }, useDeleteExam: () => ({ mutateAsync: vi.fn(), isPending: false }) }))
vi.mock('../../../../hooks/useExamCourses', () => ({ examCourseKeys: { list: (id: string) => ['exam-courses', id] } }))
const api = vi.hoisted(() => ({ createExam: vi.fn(), getExam: vi.fn(), updateExam: vi.fn() }))
vi.mock('../../../../services/academics.service', () => ({ ...api, parseApiError: (e: Error) => ({ message: e.message }) }))

const ctx = (over: object = {}) =>
  ({
    schoolId: 's1',
    academicYearId: 'y1',
    yearLabel: '2026',
    today: '2026-12-01',
    terms: [{ id: 't1', name: 'Term 1', startDate: '2026-10-01', endDate: '2026-12-30', examStartDate: '2026-12-10', examEndDate: '2026-12-15' }],
    pattern: ['terminal', 'final'],
    gradeChoices: [{ value: '8', label: 'Grade 8' }, { value: '9', label: 'Grade 9' }],
    gradeOrder: ['8', '9'],
    gradeLabel: (g: string) => `Grade ${g}`,
    perms: { view: true, transition: true, delete: false },
    calendar: 'gregorian',
    lang: 'en',
    bs: false,
    ...over,
  }) as unknown as ExamsContext

const exam = {
  examId: 'e1',
  examName: 'Sample Terminal',
  examType: 'terminal',
  status: 'draft',
  termId: 't1',
  gradeLevels: ['8'],
  startDate: '2026-12-10',
  endDate: '2026-12-15',
  version: 1,
} as unknown as ExamResponseDto

const page = (props: Partial<Parameters<typeof ExamFormPage>[0]> = {}) => render(<ExamFormPage ctx={ctx()} mode="create" yearExams={[]} withMarks={new Set()} marksCount={0} {...props} />)

describe('ExamFormPage', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => vi.clearAllMocks())

  it('opens a new exam with a heading and a suggested name', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: /Create exam/ })).toBeInTheDocument()
    expect(document.querySelector<HTMLInputElement>('#exam-name')?.value).toMatch(/Terminal/)
  })

  it('shows a saved exam’s name and dates when editing', () => {
    page({ mode: 'edit', exam })
    expect(screen.getByRole('heading', { level: 1, name: /Edit exam/ })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Sample Terminal')).toBeInTheDocument()
    expect(screen.getByDisplayValue('2026-12-10')).toBeInTheDocument()
    expect(screen.getByDisplayValue('2026-12-15')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
  })

  it('asks for the school’s grades when none are set', () => {
    page({ ctx: ctx({ gradeChoices: [], gradeOrder: [] }) })
    expect(screen.getByText('Set the grades this school teaches first')).toBeInTheDocument()
  })

  it('does not save a new exam with no grade, and says why', async () => {
    page()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(screen.getByText('Pick at least one grade.')).toBeInTheDocument()
    expect(api.createExam).not.toHaveBeenCalled()
  })

  it('warns and saves nothing when someone else changed the exam', async () => {
    api.getExam.mockResolvedValue({ ...exam, version: 2 })
    page({ mode: 'edit', exam })
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Someone else changed this exam while you were editing')).toBeInTheDocument()
    expect(api.updateExam).not.toHaveBeenCalled()
  })
})
