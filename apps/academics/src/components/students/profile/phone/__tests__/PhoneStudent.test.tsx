/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { PhoneStudent } from '../PhoneStudent'

const m = vi.hoisted(() => ({
  billing: true,
  balance: 4500,
  cards: [] as unknown[],
  family: { id: 'f2', name: 'Tamang family' } as { id: string; name: string } | null,
  attendance: true,
  marks: [] as { date: string; status: string }[],
}))

vi.mock('@tanstack/react-router', async () => (await import('../../../../school/students/phone/__tests__/router')).routerMock())
vi.mock('@edforge/abac', () => ({
  usePersonas: () => ['accountant'],
  useResourcePermissions: () => ({ view: m.billing }),
  usePermission: (_a: string, resource: string) => (resource === 'attendance' ? m.attendance : m.billing),
}))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }),
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d.slice(0, 10) }),
  useSchoolToday: () => '2026-12-01',
}))
vi.mock('../../../../../hooks/useAttendance', () => ({
  useStudentAttendance: ({ enabled }: { enabled: boolean }) => ({ data: enabled ? m.marks : undefined }),
}))
vi.mock('../../../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83' } }),
  useGradingPeriods: () => ({ data: [], isPending: false }),
}))
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { family: m.family, siblings: [] } }) }))
vi.mock('../../../../school/gradebook/useStudentRates', () => ({
  useStudentTrends: () => ({ trends: new Map([['s1', { rate: 94, series: [90, 95, 92, 94], trend: 'stable', totalDays: 22, absentDays: 3 }]]), isLoading: false }),
}))
vi.mock('../results', async () => ({
  ...(await vi.importActual<object>('../results')),
  usePublishedCards: () => ({ cards: m.cards, isLoading: false, isError: false }),
}))
vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ isLoading: false, data: [{ studentId: 's1', balance: m.balance }] }),
  useStudentPayables: (_s: string, id: string | null) => ({ data: id ? { openInvoices: [{ dueDate: '2026-09-15', amountDue: 4500 }], previousBalanceRemaining: 0, billedFees: [] } : undefined }),
}))

const student = {
  studentId: 's1',
  firstName: 'Bikash',
  lastName: 'Tamang',
  fullName: 'Bikash Tamang',
  currentGradeLevel: '5',
  studentNumber: '007',
  status: 'active',
  guardians: [{ firstName: 'Prakash', lastName: 'Tamang', relationship: 'father', phone: '9800000001', isPrimary: true, hasPortalAccess: true, canPickup: true }],
  classrooms: [{ classroomId: 'c1', name: '5 A English', subject: 'English' }, { classroomId: 'c2', name: '5 A Maths', subject: 'Maths' }],
  currentEnrollment: { enrollmentId: 'en1', academicYearId: 'y83', enrollmentDate: '2024-04-13', gradeLevel: '5', status: 'enrolled' },
} as never

const card = (id: string, gpa: number, grade: string, at: string) => ({ cardId: id, examId: `ex-${id}`, termGpa: gpa, overallGrade: grade, status: 'published', publishedAt: at, updatedAt: at, courseScores: [] })

describe('The student on a phone (E4)', () => {
  beforeEach(() => {
    setPhone()
    m.billing = true
    m.balance = 4500
    m.family = { id: 'f2', name: 'Tamang family' }
    m.cards = [card('a', 2.9, 'B', '2026-08-01'), card('b', 3.2, 'B+', '2026-10-20')]
    m.attendance = true
    m.marks = [
      { date: '2026-11-26', status: 'absent' },
      { date: '2026-11-27', status: 'absent' },
      { date: '2026-11-30', status: 'present' },
      { date: '2026-12-01', status: 'present' },
    ]
  })
  afterEach(() => resetViewport())

  it('has a back, no tab strip, three actions and this term at a glance', () => {
    render(<PhoneStudent student={student} more={[{ label: 'Edit student', onSelect: vi.fn() }]} />)
    expect(screen.getByRole('heading', { name: 'Bikash Tamang', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Grade 5 · No. 007')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('href', '/academics/students')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()

    const actions = screen.getByRole('navigation', { name: 'Quick actions' })
    expect(within(actions).getByRole('link', { name: /Call father/ })).toHaveAttribute('href', 'tel:9800000001')
    expect(within(actions).getByRole('link', { name: /Family/ })).toHaveAttribute('href', '/academics/students?tab=families&family=f2')
    expect(within(actions).getByRole('link', { name: /Take a payment/ })).toHaveAttribute('href', '/finance/payments/record?studentId=s1')

    const today = screen.getByRole('region', { name: 'Today' })
    expect(within(today).getByText('Present')).toHaveClass('text-[rgb(var(--state-success-fg))]')
    const late = within(today).getByText(/owed · 77 days late/)
    expect(late).toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(within(today).getByText('Fees due')).toBeInTheDocument()

    const term = screen.getByRole('region', { name: 'This term' })
    expect(within(term).getByText(/94% present · 3 days absent/)).toBeInTheDocument()
    const report = within(term).getByRole('link', { name: /Report card/ })
    expect(report).toHaveAttribute('href', '/academics/students/s1?tab=results')
    expect(within(report).getByText('Published')).toBeInTheDocument()
    expect(within(report).getByText('2026-10-20 · B+')).toBeInTheDocument()
    expect(within(term).queryByText(/GPA/)).not.toBeInTheDocument()
    expect(within(term).getByText('Absent 3+ days in a row')).toBeInTheDocument()
    expect(within(term).getByText('No')).toBeInTheDocument()

    const records = screen.getByRole('region', { name: 'Records' })
    expect(within(records).getByRole('link', { name: /Classes/ })).toHaveAttribute('href', '/academics/students/s1?tab=classes')
    expect(within(records).getByText('2 classes')).toBeInTheDocument()
  })

  it('never puts a restricted guardian on the Call action', () => {
    const mother = { firstName: 'Maya', lastName: 'Tamang', relationship: 'mother', phone: '9800000002', isPrimary: true, contactRestricted: true }
    const father = { firstName: 'Prakash', lastName: 'Tamang', relationship: 'father', phone: '9800000001', isPrimary: false }
    const { unmount } = render(<PhoneStudent student={{ ...(student as object), guardians: [mother, father] } as never} more={[]} />)
    expect(within(screen.getByRole('navigation', { name: 'Quick actions' })).getByRole('link', { name: /Call father/ })).toHaveAttribute('href', 'tel:9800000001')
    unmount()
    render(<PhoneStudent student={{ ...(student as object), guardians: [mother] } as never} more={[]} />)
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
  })

  it('goes back to the family it was opened from, and leaves fees and payment out without billing', () => {
    m.billing = false
    render(<PhoneStudent student={student} fromFamily="f2" more={[]} />)
    expect(screen.getByRole('link', { name: 'Tamang family' })).toHaveAttribute('href', '/academics/students?tab=families&family=f2')
    expect(screen.queryByText('Fees due')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Take a payment/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Profile/ })).toHaveAttribute('href', '/academics/students/s1?tab=profile&family=f2')
  })

  it('says the report card is not published yet, without a link, when nothing is published', () => {
    m.cards = []
    render(<PhoneStudent student={student} more={[]} />)
    const term = screen.getByRole('region', { name: 'This term' })
    expect(within(term).getByText('Not published yet')).toBeInTheDocument()
    expect(within(term).queryByRole('link', { name: /Report card/ })).not.toBeInTheDocument()
  })

  it('opens on today: a day not marked yet, the class teacher, and a run of absences', () => {
    m.marks = [
      { date: '2026-11-25', status: 'absent' },
      { date: '2026-11-26', status: 'absent' },
      { date: '2026-11-30', status: 'absent' },
    ]
    const withHome = { ...(student as object), classrooms: [{ classroomId: 'h', name: 'Grade 5 A', teacherName: 'Sita Rai' }] } as never
    render(<PhoneStudent student={withHome} more={[]} />)
    const today = screen.getByRole('region', { name: 'Today' })
    expect(today.compareDocumentPosition(screen.getByRole('region', { name: 'This term' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(today).getByText('Not marked yet')).toBeInTheDocument()
    expect(within(today).getByText('Sita Rai')).toBeInTheDocument()
    const term = screen.getByRole('region', { name: 'This term' })
    expect(within(term).getByText('Yes · 3 days')).toHaveClass('text-[rgb(var(--state-danger-fg))]')
  })

  it('leaves the day and the run out without attendance access, never a guess', () => {
    m.attendance = false
    render(<PhoneStudent student={student} more={[]} />)
    expect(screen.queryByText('Not marked yet')).not.toBeInTheDocument()
    expect(screen.queryByText('Present')).not.toBeInTheDocument()
    expect(screen.queryByText(/days in a row/)).not.toBeInTheDocument()
  })
})
