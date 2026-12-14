/// <reference types="@testing-library/jest-dom" />
/**
 * A closed classroom refuses attendance and marks writes with 409
 * SECTION_CLOSED (once the server's lock is on). Each write words it, with no
 * flag check here, mocked at the API boundary with a real envelope.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import type * as I18n from '@edforge/i18n'
import { toast } from 'sonner'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { buildColumns, buildMarkRows, type ProgressGrade } from '../../../../lib/progress'
import { useRecordBulkSectionAttendance, useRecordSectionAttendance, useUpdateSectionAttendance } from '../../../../hooks/useSectionAttendance'
import { RecordMarksStep } from '../steps/RecordMarksStep'
import { MarksLens } from '../ProgressLenses'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
// The hooks word refusals with the shell's i18n instance, which tests don't start: read the English file.
vi.mock('@edforge/i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof I18n>()
  const { default: en } = await import('@edforge/i18n/locales/en/academics.json')
  const lookup = (key: string) => key.replace(/^academics:/, '').split('.').reduce<unknown>((n, k) => (n as Record<string, unknown> | undefined)?.[k], en)
  return { ...actual, i18n: new Proxy(actual.i18n, { get: (target, prop, receiver) => (prop === 't' ? lookup : Reflect.get(target, prop, receiver)) }) }
})
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiPatch, apiPost } from '../../../../lib/api'

const post = apiPost as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const CLOSED = 'This classroom is closed. Reopen it to make changes.'
const sectionClosed = () =>
  Object.assign(new Error('This classroom is closed; reopen it to make changes.'), {
    response: {
      status: 409,
      data: {
        statusCode: 409,
        errorCode: 'CONFLICT',
        code: 'SECTION_CLOSED',
        message: 'This classroom is closed; reopen it to make changes.',
        meta: { sectionId: 'sec-1', endDate: '2026-11-20' },
        timestamp: '2026-11-24T00:00:00Z',
        requestId: 'r',
        path: '/academics',
      },
    },
  })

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
const section = { sectionId: 'sec-1', schoolId: SCHOOL, courseId: 'c1', courseName: 'ECD', primaryTeacherId: 'staff-1' } as SectionResponseDto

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

beforeEach(() => vi.clearAllMocks())

describe('SECTION_CLOSED on attendance writes', () => {
  it('a refused roll call says the classroom is closed', async () => {
    post.mockRejectedValue(sectionClosed())
    const { result } = renderHook(() => useRecordBulkSectionAttendance(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ date: '2026-11-21', schoolId: SCHOOL, sectionId: 'sec-1', records: [{ studentId: 's1', status: 'present' }] }).catch(() => {})
    })
    expect(post).toHaveBeenCalledWith('/academics/section-attendance/bulk', expect.objectContaining({ sectionId: 'sec-1' }))
    expect(toast.error).toHaveBeenCalledWith(CLOSED, expect.objectContaining({ description: expect.anything() }))
  })

  it('a refused single mark says the classroom is closed', async () => {
    post.mockRejectedValue(sectionClosed())
    const { result } = renderHook(() => useRecordSectionAttendance(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ date: '2026-11-21', schoolId: SCHOOL, sectionId: 'sec-1', studentId: 's1', status: 'present' } as never).catch(() => {})
    })
    expect(toast.error).toHaveBeenCalledWith(CLOSED, expect.objectContaining({ description: expect.anything() }))
  })

  it('a refused correction says the classroom is closed, not that someone else changed it', async () => {
    patch.mockRejectedValue(sectionClosed())
    const { result } = renderHook(() => useUpdateSectionAttendance(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ date: '2026-11-20', sectionId: 'sec-1', studentId: 's1', status: 'absent', schoolId: SCHOOL }).catch(() => {})
    })
    expect(patch).toHaveBeenCalledWith(`/academics/section-attendance/2026-11-20/sec-1/s1?schoolId=${SCHOOL}`, expect.objectContaining({ status: 'absent' }))
    expect(toast.error).toHaveBeenCalledWith(CLOSED, expect.objectContaining({ description: expect.anything() }))
    expect(toast.error).not.toHaveBeenCalledWith(expect.stringMatching(/Someone else/))
  })
})

describe('SECTION_CLOSED on marks writes', () => {
  it('Record marks says the classroom is closed', async () => {
    post.mockRejectedValue(sectionClosed())
    const user = userEvent.setup()
    render(<Marks />, { wrapper })
    await user.type(screen.getByRole('textbox', { name: /^Mark for Bikash Gurung/ }), '12')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/record/bulk', expect.objectContaining({ sectionId: 'sec-1' })))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(`Couldn't save the marks: ${CLOSED}`))
  })

  it('a mark edited in place says the classroom is closed', async () => {
    post.mockRejectedValue(sectionClosed())
    const user = userEvent.setup()
    render(<Lens />, { wrapper })
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    await user.click(within(table).getByRole('button', { name: /^Bikash Gurung, Unit 3 Quiz/ }))
    await user.type(within(table).getByRole('textbox', { name: /^Mark for Bikash Gurung, Unit 3 Quiz/ }), '12{Enter}')
    await waitFor(() => expect(post).toHaveBeenCalledWith('/academics/grades/record', expect.objectContaining({ studentId: 's2', sectionId: 'sec-1' })))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(`Couldn't save the mark for Bikash Gurung: ${CLOSED}`))
  })
})
