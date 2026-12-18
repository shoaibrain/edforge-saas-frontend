import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const portal = vi.hoisted(() => ({ studentId: 'stu-1' as string | null }))
vi.mock('../StudentPortalLayout', () => ({ useStudentPortal: () => ({ studentId: portal.studentId }) }))
vi.mock('@edforge/i18n', () => ({ loadNamespaces: () => Promise.resolve() }))
vi.mock('../../../components/layout/LoadingScreen', () => ({ LoadingScreen: () => <p>loading</p> }))
vi.mock('../../../components/layout/AccessFallback', () => ({ AccessFallback: () => <p>no access</p> }))
vi.mock('@edforge/academics/family', () => ({
  FamilyRecord: ({ studentId, tab }: { studentId: string; tab: string }) => <p>{`record ${studentId} ${tab}`}</p>,
  FamilySchedule: ({ studentId }: { studentId: string }) => <p>{`schedule ${studentId}`}</p>,
}))

import { StudentAttendancePage, StudentGradesPage, StudentSchedulePage } from '../StudentOwnRecord'

beforeEach(() => {
  portal.studentId = 'stu-1'
})

describe('student portal landing pages', () => {
  it('shows the student their own grades and attendance, read only', async () => {
    const grades = render(<StudentGradesPage />)
    expect(await screen.findByText('record stu-1 results')).toBeInTheDocument()
    grades.unmount()
    render(<StudentAttendancePage />)
    expect(await screen.findByText('record stu-1 attendance')).toBeInTheDocument()
  })

  it('shows the class day for the student', async () => {
    render(<StudentSchedulePage />)
    expect(await screen.findByText('schedule stu-1')).toBeInTheDocument()
  })

  it('reads nothing without the student behind the signed-in account', () => {
    portal.studentId = null
    render(<StudentGradesPage />)
    expect(screen.getByText('no access')).toBeInTheDocument()
  })
})
