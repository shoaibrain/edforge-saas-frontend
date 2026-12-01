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
}))

vi.mock('@tanstack/react-router', async () => (await import('../../../../school/students/phone/__tests__/router')).routerMock())
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ view: m.billing }) }))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }),
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d.slice(0, 10) }),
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
  classrooms: [{ classroomId: 'c1', name: '5 A English' }, { classroomId: 'c2', name: '5 A Maths' }],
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
    expect(within(actions).getByRole('link', { name: /Take payment/ })).toHaveAttribute('href', '/finance/payments/record?studentId=s1')

    const term = screen.getByRole('region', { name: 'This term' })
    expect(within(term).getByText(/94% present · 3 days absent/)).toBeInTheDocument()
    expect(within(term).getByRole('link', { name: /Latest results/ })).toHaveAttribute('href', '/academics/students/s1?tab=results')
    expect(within(term).getByText('GPA 3.2 · B+ · up from 2.9')).toBeInTheDocument()
    const late = within(term).getByText(/owed · 77 days late/)
    expect(late).toHaveClass('text-[rgb(var(--state-danger-fg))]')

    const records = screen.getByRole('region', { name: 'Records' })
    expect(within(records).getByRole('link', { name: /Classes/ })).toHaveAttribute('href', '/academics/students/s1?tab=classes')
    expect(within(records).getByText('2 classes')).toBeInTheDocument()
  })

  it('goes back to the family it was opened from, and leaves fees and payment out without billing', () => {
    m.billing = false
    render(<PhoneStudent student={student} fromFamily="f2" more={[]} />)
    expect(screen.getByRole('link', { name: 'Tamang family' })).toHaveAttribute('href', '/academics/students?tab=families&family=f2')
    expect(screen.queryByText('Fees')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Take payment/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Profile/ })).toHaveAttribute('href', '/academics/students/s1?tab=profile&family=f2')
  })

  it('leaves the results row out when nothing is published', () => {
    m.cards = []
    render(<PhoneStudent student={student} more={[]} />)
    expect(screen.queryByText('Latest results')).not.toBeInTheDocument()
  })
})
