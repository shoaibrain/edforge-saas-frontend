/// <reference types="@testing-library/jest-dom" />
/**
 * Marks writes refused by the classroom-staff grant (GRADE_OTHER_SECTION,
 * SECTION_STUDENT_NOT_ENROLLED) and by the term lock (TERM_FINALIZED), worded
 * on every write path with no flag check, mocked at the API boundary with a
 * real envelope.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { buildColumns, buildMarkRows, type ProgressGrade } from '../../../../lib/progress'
import type { ClassworkData } from '../../classwork/useClassworkData'
import { ClassworkEditor } from '../../classwork/ClassworkEditor'
import { RecordMarksStep } from '../steps/RecordMarksStep'
import { FinalizeStep } from '../steps/FinalizeStep'
import { MarksLens } from '../ProgressLenses'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiPost } from '../../../../lib/api'

const post = apiPost as unknown as ReturnType<typeof vi.fn>

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const refused = (status: number, body: Record<string, unknown>) =>
  Object.assign(new Error(String(body.message)), {
    response: {
      status,
      data: { statusCode: status, errorCode: status === 403 ? 'FORBIDDEN' : 'CONFLICT', timestamp: '2026-11-24T00:00:00Z', requestId: 'r', path: '/academics/grades', ...body },
    },
  })
const notEnrolled = () =>
  refused(403, { code: 'SECTION_STUDENT_NOT_ENROLLED', message: 'Staff on a classroom may grade only the students enrolled in it', meta: { sectionId: 'sec-1', studentIds: ['s2'] } })
const otherSection = () =>
  refused(403, { code: 'GRADE_OTHER_SECTION', message: 'This grade belongs to another classroom; staff on a classroom grade only its own', meta: { sectionId: 'sec-1', gradeSectionId: 'sec-9', studentId: 's2' } })
const termFinalized = () =>
  refused(409, { code: 'TERM_FINALIZED', message: 'This term is finalized for the classroom; reopen it to make changes.', meta: { sectionId: 'sec-1', courseId: 'c1', termId: 't3' } })

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{children}</QueryClientProvider>
}

const roster = [
  { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019' },
  { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226' },
]
const grades: ProgressGrade[] = [
  { studentId: 's1', numericGrade: 90, letterGrade: 'A+', isFinal: false, updatedAt: '2026-11-01', assignments: [{ assignmentId: 'q1', assignmentName: 'Unit 3 Quiz', categoryId: 'homework', possiblePoints: 20, earnedPoints: 18, dueDate: '2026-11-18' }] },
]
const columns = buildColumns(grades, new Set())
const markRows = buildMarkRows({ roster, grades, columns, passMark: 35 })
const section = { sectionId: 'sec-1', schoolId: SCHOOL, courseId: 'c1', courseName: 'Science', primaryTeacherId: 'staff-1' } as SectionResponseDto

function Marks() {
  const { t } = useAcademicsI18n()
  return (
    <RecordMarksStep
      section={section}
      schoolId={SCHOOL}
      termId="t3"
      yearId="y1"
      termName="Term 3"
      assessment="q1"
      columns={columns}
      markRows={markRows}
      gradable={[]}
      categories={[{ id: 'homework', name: 'Homework', weight: 20, purpose: 'formative' }]}
      policy={null}
      passMark={35}
      today="2026-11-18"
      calendar="gregorian"
      onAssessment={vi.fn()}
      onDone={vi.fn()}
      t={t}
    />
  )
}

function Lens() {
  const { t } = useAcademicsI18n()
  return (
    <MarksLens
      rows={markRows}
      allRows={markRows}
      columns={columns}
      categories={[]}
      canEdit
      save={{ sectionId: 'sec-1', courseId: 'c1', schoolId: SCHOOL, termId: 't3', academicYearId: 'y1', teacherId: 'staff-1' }}
      passMark={35}
      openStudentId={null}
      onOpenStudent={vi.fn()}
      onOpenClasswork={vi.fn()}
      calendar="gregorian"
      t={t}
    />
  )
}

function Finalize() {
  const { t } = useAcademicsI18n()
  return (
    <FinalizeStep
      sectionId="sec-1"
      schoolId={SCHOOL}
      termId="t3"
      termName="Term 3"
      gradesDue={null}
      termEnd={null}
      today="2026-11-18"
      classroomName="Science 7A"
      markRows={buildMarkRows({ roster: roster.slice(0, 1), grades, columns, passMark: 35 })}
      passMark={35}
      calendar="gregorian"
      onRecordMarks={vi.fn()}
      onDone={vi.fn()}
      t={t}
    />
  )
}

const classwork = {
  categories: [{ id: 'homework', name: 'Homework', weight: 20, purpose: 'formative' }],
  topics: [],
  roster: [{ studentId: 's1', studentName: 'Aafrin Khatun' }],
  termId: 't3',
  yearId: 'y1',
} as unknown as ClassworkData

function Editor() {
  const { t } = useAcademicsI18n()
  return <ClassworkEditor section={section} schoolId={SCHOOL} data={classwork} item={null} initialType="quiz" canRecordMarks onDone={vi.fn()} t={t} />
}

beforeEach(() => vi.clearAllMocks())

describe('classroom-staff refusals on marks writes', () => {
  it('Record marks names the student who is not in this classroom', async () => {
    post.mockRejectedValue(notEnrolled())
    const user = userEvent.setup()
    render(<Marks />, { wrapper })
    await user.type(screen.getByRole('textbox', { name: /^Mark for Bikash Gurung/ }), '12')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/record/bulk', expect.objectContaining({ sectionId: 'sec-1' })))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't save the marks: Not in this classroom: Bikash Gurung. Only students enrolled here can be marked here."),
    )
  })

  it('a mark edited in place says the grade belongs to another classroom', async () => {
    post.mockRejectedValue(otherSection())
    const user = userEvent.setup()
    render(<Lens />, { wrapper })
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    await user.click(within(table).getByRole('button', { name: /^Bikash Gurung, Unit 3 Quiz/ }))
    await user.type(within(table).getByRole('textbox', { name: /^Mark for Bikash Gurung, Unit 3 Quiz/ }), '12{Enter}')
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/record', expect.objectContaining({ studentId: 's2', sectionId: 'sec-1' })))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't save the mark for Bikash Gurung: Bikash Gurung's grade belongs to another classroom. Only that classroom's staff can change it.",
      ),
    )
  })
})

describe('TERM_FINALIZED on the remaining marks writes', () => {
  it('a new classwork item says why its marks column was not added', async () => {
    post.mockImplementation(async (url: string) => {
      if (url === '/academics/classwork') return { itemId: 'cw-1' }
      throw termFinalized()
    })
    const user = userEvent.setup()
    render(<Editor />, { wrapper })
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Unit 4 Quiz')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/record/bulk', expect.objectContaining({ sectionId: 'sec-1', termId: 't3' })))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Saved, but the marks column couldn't be added: This term is finalized for this classroom. Unfinalize it first to make changes."),
    )
  })

  it('finalizing a closed classroom says so in place', async () => {
    post.mockRejectedValue(refused(409, { code: 'SECTION_CLOSED', message: 'This classroom is closed; reopen it to make changes.', meta: { sectionId: 'sec-1' } }))
    const user = userEvent.setup()
    render(<Finalize />, { wrapper })
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /^Finalize/ }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/finalize/bulk', { sectionId: 'sec-1', termId: 't3', schoolId: SCHOOL }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This classroom is closed. Reopen it to make changes.')
  })
})
