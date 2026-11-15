/// <reference types="@testing-library/jest-dom" />
/**
 * StudentSelector — "Add Students to Section" modal.
 *
 * Data hooks are stubbed; the grade/sibling/capacity/enroll behaviour under
 * test lives in the component and lib/section-candidates.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type * as EdforgeUi from '@edforge/ui'

const state = vi.hoisted(() => ({
  course: { gradeLevels: ['4'] } as { gradeLevels: string[] } | undefined,
  enrollments: [] as any[],
  students: [] as any[],
  siblings: new Map<string, string>(),
  outcomes: [] as any[],
}))
const mutateAsync = vi.fn(async (vars: any) => {
  vars.onProgress?.(vars.studentIds.length, vars.studentIds.length)
  return state.outcomes.length
    ? state.outcomes
    : vars.studentIds.map((studentId: string) => ({ studentId, status: 'enrolled' }))
})
const toastMock = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn() }))

vi.mock('sonner', () => ({ toast: toastMock }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useCourses', () => ({
  useCourse: () => ({ data: state.course, isLoading: false }),
}))
vi.mock('../../../hooks/useSections', () => ({
  useSectionEnrollmentCandidates: () => ({
    data: { enrollments: state.enrollments, students: state.students, truncated: false },
    isLoading: false,
    isError: false,
  }),
  useSiblingSectionStudents: () => ({ siblingSectionByStudent: state.siblings, isLoading: false }),
  useBulkEnrollStudents: () => ({ mutateAsync }),
}))
vi.mock('@edforge/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof EdforgeUi>()),
  Modal: ({ children, title, description, open }: any) =>
    open ? (
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
        {children}
      </div>
    ) : null,
}))

import { StudentSelector } from '../StudentSelector'

const SECTION: any = {
  sectionId: 'sec-b',
  courseId: 'course-1',
  academicYearId: 'year-1',
  maxEnrollment: 30,
  currentEnrollment: 1,
  sectionNumber: 'SOC04B',
}

function seed(grade4 = 3) {
  state.enrollments = []
  state.students = []
  for (let i = 1; i <= grade4; i++) {
    state.enrollments.push({ studentId: `g4-${i}`, gradeLevel: '4', status: 'enrolled' })
    state.students.push({ studentId: `g4-${i}`, firstName: 'Four', lastName: `Student${i}`, studentNumber: `N4-${i}` })
  }
  state.enrollments.push({ studentId: 'g7-1', gradeLevel: '7', status: 'enrolled' })
  state.students.push({ studentId: 'g7-1', firstName: 'Seven', lastName: 'Student', studentNumber: 'N7-1' })
}

function renderSelector(overrides: Partial<React.ComponentProps<typeof StudentSelector>> = {}) {
  const onClose = vi.fn()
  render(
    <StudentSelector
      open
      onClose={onClose}
      section={SECTION}
      rosterStudentIds={[]}
      rosterCount={1}
      rosterLoaded
      {...overrides}
    />
  )
  return { onClose }
}

const rowCheckbox = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) })

describe('StudentSelector', () => {
  beforeEach(() => {
    cleanup()
    mutateAsync.mockClear()
    toastMock.success.mockClear()
    toastMock.warning.mockClear()
    state.course = { gradeLevels: ['4'] }
    state.siblings = new Map()
    state.outcomes = []
    seed()
  })

  it("defaults to the course's grade and can widen to all grades", async () => {
    const user = userEvent.setup()
    renderSelector()
    expect(screen.getByRole('button', { name: 'Grade 4' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Four Student1')).toBeInTheDocument()
    expect(screen.queryByText('Seven Student')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'All grades' }))
    expect(screen.getByText('Seven Student')).toBeInTheDocument()
  })

  it('hides students already on this roster', () => {
    renderSelector({ rosterStudentIds: ['g4-2'] })
    expect(screen.queryByText('Four Student2')).toBeNull()
    expect(screen.getByText('Four Student1')).toBeInTheDocument()
  })

  it('shows a loader until the roster has loaded', () => {
    renderSelector({ rosterLoaded: false })
    expect(screen.queryByText('Four Student1')).toBeNull()
    expect(screen.getByText('Loading students...')).toBeInTheDocument()
  })

  it('disables sibling-section students and leaves them out of Select all', async () => {
    const user = userEvent.setup()
    state.siblings = new Map([['g4-3', 'SOC04A']])
    renderSelector()

    expect(screen.getByText('Already in SOC04A')).toBeInTheDocument()
    expect(rowCheckbox('Four Student3')).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: 'Select all students shown' }))
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    expect(rowCheckbox('Four Student3')).not.toBeChecked()
  })

  it('caps Select all at the spots remaining', async () => {
    const user = userEvent.setup()
    seed(5)
    renderSelector({ section: { ...SECTION, maxEnrollment: 4, currentEnrollment: 1 } })

    await user.click(screen.getByRole('checkbox', { name: 'Select all students shown' }))
    expect(screen.getByText('3 selected')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Only 3 spots left')
  })

  it('falls back to all grades when no student matches the course grades', () => {
    state.course = { gradeLevels: ['9'] }
    renderSelector()
    expect(screen.getByText(/so all grades are shown/)).toBeInTheDocument()
    expect(screen.getByText('Seven Student')).toBeInTheDocument()
  })

  it('shows all grades with no grade chips when the course has none', () => {
    state.course = undefined
    renderSelector({ section: { ...SECTION, courseId: undefined } })
    expect(screen.queryByRole('button', { name: 'All grades' })).toBeNull()
    expect(screen.getByText('Seven Student')).toBeInTheDocument()
  })

  it('enrolls every selected student in one run and closes on success', async () => {
    const user = userEvent.setup()
    const { onClose } = renderSelector()
    await user.click(screen.getByRole('checkbox', { name: 'Select all students shown' }))
    await user.click(screen.getByRole('button', { name: 'Enroll (3)' }))

    expect(mutateAsync).toHaveBeenCalledTimes(1)
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({
      sectionId: 'sec-b',
      schoolId: 'school-1',
      studentIds: ['g4-1', 'g4-2', 'g4-3'],
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toastMock.success).toHaveBeenCalledWith('3 students enrolled')
  })

  it('keeps failed students selected with a readable reason on partial failure', async () => {
    const user = userEvent.setup()
    state.outcomes = [
      { studentId: 'g4-1', status: 'enrolled' },
      {
        studentId: 'g4-2',
        status: 'failed',
        message: 'Student 0b8f8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b is withdrawn and cannot be enrolled',
      },
      { studentId: 'g4-3', status: 'not_attempted' },
    ]
    const { onClose } = renderSelector()
    await user.click(screen.getByRole('checkbox', { name: 'Select all students shown' }))
    await user.click(screen.getByRole('button', { name: 'Enroll (3)' }))

    await waitFor(() => expect(toastMock.warning).toHaveBeenCalled())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent)
    expect(alerts).toContain('Four Student2 is withdrawn and cannot be enrolled')
    expect(alerts).toContain('Not added — the section is full.')
    expect(within(screen.getByRole('list')).getAllByRole('checkbox', { checked: true })).toHaveLength(2)
  })
})
