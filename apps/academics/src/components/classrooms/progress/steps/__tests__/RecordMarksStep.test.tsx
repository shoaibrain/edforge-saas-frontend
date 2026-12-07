/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import { buildColumns, buildMarkRows, type ProgressGrade } from '../../../../../lib/progress'
import { RecordMarksStep } from '../RecordMarksStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const recordBulkGrades = vi.fn()
const onDone = vi.fn()

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../../services/academics.service')),
  recordBulkGrades: (...a: unknown[]) => recordBulkGrades(...a),
}))

const roster = [
  { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019' },
  { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226' },
]
const grades: ProgressGrade[] = [
  { studentId: 's1', numericGrade: 90, letterGrade: 'A+', isFinal: false, updatedAt: '2026-11-01', assignments: [{ assignmentId: 'q1', assignmentName: 'Unit 3 Quiz', categoryId: 'homework', possiblePoints: 20, earnedPoints: 18, dueDate: '2026-11-18' }] },
]
const columns = buildColumns(grades, new Set())
const markRows = buildMarkRows({ roster, grades, columns, passMark: 35 })
const section = { sectionId: 'sec-1', schoolId: SCHOOL, courseId: 'c1', courseName: 'ECD', primaryTeacherId: 'staff-1' } as SectionResponseDto

function Harness({ assessment }: { assessment?: string }) {
  const { t } = useAcademicsI18n()
  return (
    <RecordMarksStep
      section={section}
      schoolId={SCHOOL}
      termId="t3"
      yearId="y1"
      termName="Term 3"
      assessment={assessment}
      columns={columns}
      markRows={markRows}
      gradable={[{ itemId: 'cw-9', title: 'Reading Response', possible: 10, categoryId: 'homework', dueDate: '2026-11-10' }]}
      categories={[{ id: 'homework', name: 'Homework', weight: 20, purpose: 'formative' }]}
      policy={{ minimumPassingGrade: 35, letterGrades: [{ letter: 'A+', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 }, { letter: 'C', minPercentage: 35, maxPercentage: 89.99, gpaPoints: 2 }, { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0 }] }}
      passMark={35}
      today="2026-11-18"
      calendar="gregorian"
      onAssessment={vi.fn()}
      onDone={onDone}
      t={t}
    />
  )
}

function renderStep(assessment?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><Harness assessment={assessment} /></QueryClientProvider>)
}

const markBox = (name: string) => screen.getByRole('textbox', { name: new RegExp(`^Mark for ${name}`) })

describe('RecordMarksStep', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    recordBulkGrades.mockResolvedValue({ recorded: 1, errors: [] })
  })

  it('opens an existing assessment with its marks and fixed name and points', () => {
    renderStep('q1')
    expect(markBox('Aafrin Khatun')).toHaveValue('18')
    expect(screen.getByText('Unit 3 Quiz')).toBeInTheDocument()
    expect(screen.getByText(/To rename it or change its points, use ⋯ on its column/)).toBeInTheDocument()
    expect(screen.getByText('90%')).toBeInTheDocument()
  })

  it('refuses a mark above the maximum and jumps to it on save', async () => {
    const user = userEvent.setup()
    renderStep('q1')
    await user.type(markBox('Bikash Gurung'), '25')
    expect(screen.getByText('Higher than 20')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(recordBulkGrades).not.toHaveBeenCalled()
    await waitFor(() => expect(markBox('Bikash Gurung')).toHaveFocus())
  })

  it('saves only the changed rows, by the assessment id', async () => {
    const user = userEvent.setup()
    renderStep('q1')
    await user.type(markBox('Bikash Gurung'), '6')
    expect(screen.getByText('30%')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    await waitFor(() => expect(recordBulkGrades).toHaveBeenCalledTimes(1))
    expect(recordBulkGrades.mock.calls[0][0]).toMatchObject({
      termId: 't3',
      academicYearId: 'y1',
      assignment: { assignmentId: 'q1', assignmentName: 'Unit 3 Quiz', possiblePoints: 20 },
      grades: [{ studentId: 's2', studentName: 'Bikash Gurung', earnedPoints: 6 }],
    })
    // Saved (S11-06): the time and the class average stay, with Done.
    expect(await screen.findByRole('status')).toHaveTextContent(/^Saved at .+ · average [\d.]+ from \d+ totals?$/)
    expect(onDone).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('heads the step "{subject} marks" with the term and classroom', () => {
    renderStep('q1')
    expect(screen.getByRole('heading', { level: 2, name: 'ECD marks' })).toBeInTheDocument()
    expect(screen.getByText(/^Term 3 · /)).toBeInTheDocument()
    expect(screen.getByText(/of \d+ entered · \d+ left$/)).toBeInTheDocument()
  })

  it('links a classwork item by its id and due date', async () => {
    const user = userEvent.setup()
    renderStep('cw:cw-9')
    expect(screen.getByText('Reading Response')).toBeInTheDocument()
    await user.type(markBox('Aafrin Khatun'), '9')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    await waitFor(() => expect(recordBulkGrades).toHaveBeenCalled())
    expect(recordBulkGrades.mock.calls[0][0].assignment).toMatchObject({ assignmentId: 'cw-9', possiblePoints: 10, dueDate: '2026-11-10', assessmentCategory: 'formative', categoryId: 'homework' })
  })

  it('asks a new assessment for a name and points before saving', async () => {
    const user = userEvent.setup()
    renderStep('new')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(screen.getByText('Give the assessment a name')).toBeInTheDocument()
    expect(screen.getByText('Enter the points it is out of')).toBeInTheDocument()
    expect(recordBulkGrades).not.toHaveBeenCalled()
  })

  it('fills marks from a pasted preview', async () => {
    const user = userEvent.setup()
    renderStep('q1')
    await user.click(screen.getByRole('button', { name: 'Paste from a spreadsheet' }))
    await user.click(screen.getByRole('textbox', { name: /Paste two columns/ }))
    await user.paste('S-226\t12\nNobody\t3')
    expect(screen.getByText('1 row matches a student')).toBeInTheDocument()
    expect(screen.getByText('1 not matched: Nobody')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fill 1 mark' }))
    expect(markBox('Bikash Gurung')).toHaveValue('12')
  })
})
