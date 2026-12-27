/**
 * The record's address (/students/$studentId): a student who left this school
 * shows the historical banner with their years here, also when the full
 * profile is closed to this school; a student with no login offers Give login
 * and a student who left offers Re-enroll.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { asHostingFailure } from '@edforge/api-client/errors'

const STUDENT_ID = '11111111-1111-4111-8111-111111111111'

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ studentId: STUDENT_ID }),
  useSearch: () => ({}),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/i18n', async () => ({
  ...(await vi.importActual<object>('@edforge/i18n')),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ edit: true }) }))
vi.mock('../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ data: [{ yearId: 'ay-83', name: '2083' }] }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), useSchoolDate: () => ({ format: (day: string) => day }) }))

let profile: { data?: unknown; isLoading: boolean; isError: boolean; error?: unknown } = { isLoading: false, isError: false }
let atSchool: { data?: unknown } = {}
let currentYear: { yearId: string } | undefined = { yearId: 'ay-83' }
vi.mock('../../../hooks', async () => ({
  useCurrentAcademicYear: () => ({ data: currentYear }),
  useDeleteStudent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useStudentProfile: () => ({ ...profile, refetch: vi.fn() }),
  useStudentAtSchool: () => atSchool,
  useStudentProfileActions: (await vi.importActual<{ useStudentProfileActions: unknown }>('../../../hooks/useStudentProfileActions')).useStudentProfileActions,
}))
vi.mock('../../../components/students/record/useStudentRecord', () => ({
  useStudentRecord: () => ({ persona: 'admin', sees: { demographics: true }, cards: [] }),
}))
vi.mock('../../../components/students/record/usePrintReportCard', () => ({ usePrintReportCard: () => undefined }))
vi.mock('../../../components/students/record/StudentRecord', () => ({
  StudentRecord: ({ student: s, actions }: { student: { fullName: string }; actions: { label: string; onSelect: () => void }[] }) => (
    <div>
      <h1>{s.fullName}</h1>
      {actions.map((a) => (
        <button key={a.label} type="button" onClick={a.onSelect}>
          {a.label}
        </button>
      ))}
    </div>
  ),
}))
vi.mock('../../../components/enrollment/EnrollExistingStudentModal', () => ({ EnrollExistingStudentModal: () => null }))
vi.mock('../../../components/students/EditStudentModal', () => ({ EditStudentModal: () => null }))
vi.mock('../../../components/students/profile/AddToSectionModal', () => ({ AddToSectionModal: () => null }))
vi.mock('../../../components/students/profile/EditDemographicsModal', () => ({ EditDemographicsModal: () => null }))
vi.mock('../../../components/common', () => ({ NotFound: () => <div>not found</div> }))
vi.mock('../../../components/school/students/ReEnrollDialog', () => ({
  ReEnrollStudentDialog: ({ student: s, schoolId }: { student: { studentId: string }; schoolId: string }) => <div role="dialog" aria-label="Re-enroll">{`${s.studentId} ${schoolId}`}</div>,
}))
vi.mock('../../../components/students/GiveLoginDialog', () => ({
  GiveLoginDialog: ({ studentId, email }: { studentId: string; email?: string }) => <div role="dialog" aria-label="Give login">{`${studentId} ${email ?? ''}`}</div>,
}))

import { StudentProfilePage } from '../$studentId'

const student = {
  studentId: STUDENT_ID,
  firstName: 'Asha',
  lastName: 'Rai',
  fullName: 'Asha Rai',
  studentNumber: 'S-1',
  currentGradeLevel: '6',
  status: 'active',
  hasLogin: false,
  contactInfo: { email: 'asha@example.test' },
}
const historical = {
  historical: true,
  studentId: STUDENT_ID,
  schoolId: 'other-school',
  historicalSchoolId: 'school-1',
  firstName: 'Asha',
  lastName: 'Rai',
  fullName: 'Asha Rai',
  currentGradeLevel: '6',
  status: 'active',
  enrollmentsAtSchool: [{ academicYearId: 'ay-83', gradeLevel: '5', status: 'transferred', entryDate: '2026-04-14', exitWithdrawDate: '2026-08-01' }],
}

beforeEach(() => {
  profile = { data: student, isLoading: false, isError: false }
  atSchool = { data: student }
  currentYear = { yearId: 'ay-83' }
})

describe('student profile', () => {
  it('shows no historical banner for a student of this school, and whether they have a login', () => {
    render(<StudentProfilePage />)
    expect(screen.getByRole('heading', { name: 'Asha Rai' })).toBeInTheDocument()
    expect(screen.queryByText(/has left this school/)).not.toBeInTheDocument()
  })

  it('shows the historical banner with the years here when the student has left this school', () => {
    atSchool = { data: historical }
    render(<StudentProfilePage />)
    const banner = screen.getByText('Asha Rai has left this school').closest('[role="status"]') as HTMLElement
    expect(within(banner).getByRole('listitem')).toHaveTextContent('2083 · Grade 5 · Transferred · 2026-04-14 to 2026-08-01')
    expect(screen.getByRole('heading', { name: 'Asha Rai', level: 1 })).toBeInTheDocument()
  })

  it('keeps the historical record readable when the full profile is closed to this school', () => {
    profile = { isLoading: false, isError: true, error: { response: { status: 404 } } }
    atSchool = { data: historical }
    render(<StudentProfilePage />)
    expect(screen.getByRole('heading', { name: 'Asha Rai' })).toBeInTheDocument()
    expect(screen.getByText('Asha Rai has left this school')).toBeInTheDocument()
    expect(screen.queryByText('not found')).not.toBeInTheDocument()
  })

  it('a 404 with no historical record is still not found', () => {
    profile = { isLoading: false, isError: true, error: { response: { status: 404 } } }
    atSchool = {}
    render(<StudentProfilePage />)
    expect(screen.getByText('not found')).toBeInTheDocument()
  })

  it('says what did not open and that nothing was lost when the profile fails, with Try again', () => {
    profile = { isLoading: false, isError: true, error: { response: { status: 500 } } }
    atSchool = {}
    render(<StudentProfilePage />)
    const alert = screen.getByRole('alert')
    expect(within(alert).getByRole('heading', { name: 'error.recordFailed' })).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: /Try again|tryAgain/ })).toBeInTheDocument()
    expect(screen.queryByText(/Failed to Load Profile/)).not.toBeInTheDocument()
  })

  it('says the record did not open, with Try again, when the hosting refused the read', () => {
    const error = asHostingFailure({ response: { status: 403, data: '<html></html>' } })
    profile = { isLoading: false, isError: true, error }
    render(<StudentProfilePage />)
    expect(within(screen.getByRole('alert')).getByRole('button', { name: /Try again|tryAgain/ })).toBeInTheDocument()
    expect(screen.queryByText('noAccess.studentProfile')).not.toBeInTheDocument()
  })

  it('offers Give login in the actions for a student with no login', async () => {
    render(<StudentProfilePage />)
    await userEvent.click(screen.getByRole('button', { name: 'school.students.login.action' }))
    expect(screen.getByRole('dialog', { name: 'Give login' })).toHaveTextContent(`${STUDENT_ID} asha@example.test`)
  })

  it('does not offer Give login when the student has one', () => {
    profile = { data: { ...student, hasLogin: true }, isLoading: false, isError: false }
    render(<StudentProfilePage />)
    expect(screen.queryByRole('button', { name: 'school.students.login.action' })).not.toBeInTheDocument()
  })

  it('offers Re-enroll to a student who left', async () => {
    profile = { data: { ...student, status: 'inactive', hasLogin: true }, isLoading: false, isError: false }
    render(<StudentProfilePage />)
    await userEvent.click(screen.getByRole('button', { name: 'school.students.reEnroll.action' }))
    expect(screen.getByRole('dialog', { name: 'Re-enroll' })).toHaveTextContent(`${STUDENT_ID} school-1`)
  })

  it.each(['withdrawn', 'transferred', 'graduated'])('offers Re-enroll to a %s student', async (status) => {
    profile = { data: { ...student, status }, isLoading: false, isError: false }
    render(<StudentProfilePage />)
    expect(screen.getByRole('button', { name: 'school.students.reEnroll.action' })).toBeInTheDocument()
  })

  it('offers no Re-enroll to an active student, or when the school has no current year', async () => {
    const view = render(<StudentProfilePage />)
    expect(screen.queryByRole('button', { name: 'school.students.reEnroll.action' })).not.toBeInTheDocument()
    view.unmount()
    profile = { data: { ...student, status: 'withdrawn' }, isLoading: false, isError: false }
    currentYear = undefined
    render(<StudentProfilePage />)
    expect(screen.queryByRole('button', { name: 'school.students.reEnroll.action' })).not.toBeInTheDocument()
  })
})
