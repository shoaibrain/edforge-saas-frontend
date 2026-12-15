/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { EnrollmentsTab } from '../EnrollmentsTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const remove = vi.fn().mockResolvedValue(undefined)
const perms = { edit: true, delete: true }

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => perms, usePermission: () => true }))
vi.mock('@edforge/finance-services', () => ({ useStudentAccounts: () => ({ data: [] }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../common/UserAvatar', () => ({ UserAvatar: () => <span /> }))
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y83', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }, { yearId: 'y82', name: '2082', isCurrent: false, startDate: '2025-04-14', endDate: '2026-04-13' }] }),
}))
vi.mock('../../../../hooks/useStudents', () => ({ useDeleteStudent: () => ({ mutateAsync: remove, isPending: false }) }))

const enrollments = [
  { enrollmentId: 'e1', studentId: 'a', studentName: 'Aarav Purbe', gradeLevel: '10', status: 'enrolled', enrollmentType: 'new', entryDate: '2026-05-07' },
  { enrollmentId: 'e2', studentId: 'b', studentName: 'Bindu Adhikari', gradeLevel: '7', status: 'enrolled', enrollmentType: 'new', entryDate: '2026-09-22' },
  { enrollmentId: 'e3', studentId: 'c', studentName: 'Aahil Ansari', gradeLevel: '2', status: 'active', enrollmentType: 're_enrollment', entryDate: '2026-05-07' },
  { enrollmentId: 'e4', studentId: 'd', studentName: 'Priya Adhikari', gradeLevel: '6', status: 'withdrawn', exitWithdrawDate: '2026-08-01', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated', transferCertificateNumber: 'TC-2083-014', transferCertificateIssueDate: '2026-08-02' },
  { enrollmentId: 'e5', studentId: 'e', studentName: 'Ram Thapa', gradeLevel: '5', status: 'withdrawn', exitWithdrawDate: '2026-06-01', exitWithdrawTypeDescriptor: 'No show' },
]
const summary = vi.fn()
vi.mock('../../../../hooks/useEnrollments', () => ({
  useEnrollments: () => ({ data: { pages: [{ items: enrollments }] }, isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn() }),
  useEnrollmentSummary: (args: unknown) => summary(args),
  flattenEnrollmentPages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
}))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    students: [
      { studentId: 'p1', firstName: 'Manisha', lastName: 'Chaudhary', fullName: 'Manisha Chaudhary', currentGradeLevel: '4', status: 'pending', studentNumber: 'DPPSW-265', createdAt: '2026-10-19' },
      { studentId: 'p2', firstName: 'Liam', lastName: 'Import_49159', fullName: 'Liam Import_49159', currentGradeLevel: '6', status: 'pending', studentNumber: 'DPPSW-297', createdAt: '2026-11-09' },
      { studentId: 'a', firstName: 'Aarav', lastName: 'Purbe', currentGradeLevel: '10', status: 'active', studentNumber: 'DPPSW-001' },
      { studentId: 'c', firstName: 'Aahil', lastName: 'Ansari', currentGradeLevel: '2', status: 'active', studentNumber: 'DPPSW-016' },
    ],
    today: '2026-11-18',
    classrooms: new Map([['a', 3], ['b', 5]]),
    loading: { roster: false },
  }),
}))

beforeEach(() => {
  search = {}
  summary.mockReset()
  summary.mockReturnValue({ data: { totalEnrolled: 2, byGradeLevel: {}, byStatus: {} }, isLoading: false })
  navigate.mockClear()
  remove.mockClear()
  Object.assign(perms, { edit: true, delete: true })
})

const nameCells = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('b')?.textContent)

describe('EnrollmentsTab', () => {
  it('shows the year span, day, and stage counts; opens on pending', () => {
    render(<EnrollmentsTab />)
    expect(screen.getByText(/April 14, 2026 to April 13, 2027/)).toHaveTextContent('day 219 of 365')
    const stages = within(screen.getByRole('group', { name: 'Enrollments by stage' })).getAllByRole('button').map((b) => b.textContent)
    expect(stages[0]).toContain('Pending2')
    expect(stages[1]).toContain('Enrolled2')
    expect(stages[2]).toContain('Left1')
    expect(stages[4]).toContain('No-show1')
    expect(screen.getByRole('button', { name: /Pending/ })).toHaveAttribute('aria-pressed', 'true')
    expect(nameCells()).toEqual(['Manisha Chaudhary', 'Liam Import_49159'])
  })

  it("Enrolled is the server's count for the selected year, not the rows counted in the browser", () => {
    search = { year: 'y82' }
    const view = render(<EnrollmentsTab />)
    expect(summary).toHaveBeenLastCalledWith({ schoolId: 'school-1', yearId: 'y82' })
    const enrolledCard = () => within(screen.getByRole('group', { name: 'Enrollments by stage' })).getAllByRole('button')[1]
    expect(enrolledCard()).toHaveTextContent('Enrolled2')
    summary.mockReturnValue({ data: undefined, isLoading: true })
    view.rerender(<EnrollmentsTab />)
    expect(enrolledCard()).toHaveTextContent('Enrolled…')
    summary.mockReturnValue({ data: undefined, isLoading: false })
    view.rerender(<EnrollmentsTab />)
    expect(enrolledCard()).toHaveTextContent('Enrolled—')
  })

  it('pending rows offer Finish admission, and Remove record for test records', async () => {
    render(<EnrollmentsTab />)
    const manisha = screen.getAllByRole('row').find((r) => r.textContent?.includes('Manisha')) as HTMLElement
    expect(within(manisha).getByRole('link', { name: 'Finish admission' })).toHaveAttribute('href', '/students/new?finish=p1')
    expect(within(manisha).queryByRole('button', { name: 'Remove record' })).not.toBeInTheDocument()
    const liam = screen.getAllByRole('row').find((r) => r.textContent?.includes('Liam')) as HTMLElement
    await userEvent.click(within(liam).getByRole('button', { name: 'Remove record' }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove student' }))
    expect(remove).toHaveBeenCalledWith('p2')
  })

  it('enrolled sorts newest first, says how they joined, and flags no classroom', () => {
    search = { stage: 'enrolled' }
    render(<EnrollmentsTab />)
    expect(nameCells()).toEqual(['Bindu Adhikari', 'Aahil Ansari', 'Aarav Purbe'])
    const aahil = screen.getAllByRole('row').find((r) => r.textContent?.includes('Aahil')) as HTMLElement
    expect(aahil).toHaveTextContent('Returning')
    expect(aahil).toHaveTextContent('No classroom')
    expect(within(aahil).getByRole('link', { name: 'Add to a classroom' })).toHaveAttribute('href', '/classrooms?grade=2')
  })

  it('left rows show the exit reason; a stage click sets the URL', async () => {
    search = { stage: 'left' }
    const view = render(<EnrollmentsTab />)
    expect(screen.getByText('Withdrew · moved away')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /No-show/ }))
    expect(search.stage).toBe('noshow')
    view.rerender(<EnrollmentsTab />)
    expect(screen.getByText('Never came')).toBeInTheDocument()
  })

  it('a leaver given a transfer certificate shows its number and issue date', () => {
    search = { stage: 'left' }
    render(<EnrollmentsTab />)
    expect(screen.getByText('Transfer certificate TC-2083-014, issued August 2, 2026')).toBeInTheDocument()
  })

  it('hides Finish admission and Remove without permission', () => {
    Object.assign(perms, { edit: false, delete: false })
    render(<EnrollmentsTab />)
    expect(screen.queryByRole('link', { name: 'Finish admission' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove record' })).not.toBeInTheDocument()
  })
})
