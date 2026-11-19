/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type * as UI from '@edforge/ui'
import { AddStudentPage } from '../AddStudentPage'

let search: Record<string, unknown> = {}
const navigate = vi.fn()
const createStudent = vi.fn()
const createEnrollment = vi.fn()
const checkDuplicate = vi.fn()
const addMember = vi.fn().mockResolvedValue(undefined)
const createFamily = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s && Object.keys(s).some((k) => s[k]) ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <ui.Input data-testid="date" value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../common/UserAvatar', () => ({ UserAvatar: () => <span /> }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: vi.fn() }))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' } }),
}))
vi.mock('../../../../hooks/useGradeOptions', () => ({
  useSchoolEnabledGradeOptions: () => ({ options: ['1', '2', '3', '4'].map((value) => ({ value, label: value })) }),
}))
const sibling = {
  studentId: 'sib', firstName: 'Rohan', lastName: 'Sharma', currentGradeLevel: '3', status: 'active', studentNumber: 'S-010',
  guardians: [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true }],
  contactInfo: { address: { city: 'Lalitpur' } },
}
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({ data: studentId === 'sib' ? sibling : undefined }),
  useCheckDuplicate: () => ({ mutate: checkDuplicate }),
  useCreateStudent: () => ({ mutateAsync: createStudent }),
  useCreateEnrollment: () => ({ mutateAsync: createEnrollment }),
}))
vi.mock('../../../../hooks/useFamily', () => ({
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useAddFamilyMember: () => ({ mutateAsync: addMember }),
}))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    students: [sibling, { studentId: 'x', firstName: 'Mina', lastName: 'Thapa', currentGradeLevel: '4', status: 'active', studentNumber: 'S-011', guardians: [] }],
    familyOf: new Map(),
    familiesOn: true,
    today: '2026-11-18',
  }),
}))

beforeEach(() => {
  search = {}
  for (const m of [navigate, createStudent, createEnrollment, checkDuplicate, addMember, createFamily]) m.mockReset()
  checkDuplicate.mockImplementation((_p, o: { onSuccess: (r: unknown) => void }) => o.onSuccess({ matches: [] }))
  createStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099' })
  createEnrollment.mockResolvedValue({ enrollmentId: 'e1' })
  addMember.mockResolvedValue(undefined)
  createFamily.mockResolvedValue({ id: 'fam-1' })
})

const admit = () => screen.getByRole('button', { name: /^Admit / })

async function fillChild(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('First name'), 'Asha')
  await user.type(screen.getByLabelText('Last name'), 'Sharma')
  await user.click(screen.getByLabelText('Girl'))
  const [dob] = screen.getAllByTestId('date')
  await user.clear(dob)
  await user.type(dob, '2017-05-01')
  await user.click(screen.getByRole('radio', { name: /^Grade 4,/ }))
}

describe('AddStudentPage', () => {
  it('keeps Admit locked until the checks pass, then admits a first child and shows the welcome', async () => {
    const user = userEvent.setup()
    render(<AddStudentPage />)
    expect(admit()).toBeDisabled()
    expect(within(screen.getByRole('list', { name: 'Checks' })).getByText('Add name, gender and birthday')).toBeInTheDocument()

    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())

    await user.click(admit())
    expect(createStudent).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Asha', lastName: 'Sharma', schoolId: 'school-1', currentGradeLevel: '4' }))
    expect(createEnrollment).toHaveBeenCalledWith(expect.objectContaining({ studentId: 'new-1', academicYearId: 'y83', gradeLevel: '4' }))
    expect(addMember).not.toHaveBeenCalled()
    expect(await screen.findByRole('heading', { name: 'Welcome, Asha!' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open profile/ })).toHaveAttribute('href', '/students/new-1')
  })

  it('blocks a likely duplicate until the operator says why it is a different child', async () => {
    checkDuplicate.mockImplementation((_p, o: { onSuccess: (r: unknown) => void }) =>
      o.onSuccess({ matches: [{ studentId: 'old', firstName: 'Asha', lastName: 'Sharma', dateOfBirth: '2017-05-01', currentGradeLevel: '3', status: 'withdrawn', confidence: 'high', matchReasons: [] }] }),
    )
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    const banner = await screen.findByRole('alert', {}, { timeout: 2000 })
    expect(banner).toHaveTextContent('studied here before')
    expect(within(banner).getByRole('button', { name: 'Re-enroll' })).toBeInTheDocument()
    expect(screen.getByText('Matches a record we have: choose what to do')).toBeInTheDocument()
    await user.click(within(banner).getByRole('button', { name: "It's a different child" }))
    await user.click(screen.getByLabelText('A twin'))
    expect(screen.getByText('No other record matches')).toBeInTheDocument()
  })

  it('finds a family by a sibling name, carries its guardians over, and links the new student', async () => {
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await user.type(screen.getByLabelText('Find the family'), 'Rohan')
    const hit = within(screen.getByRole('listbox', { name: 'Families found' })).getByRole('option')
    expect(hit).toHaveTextContent('Sharma family')
    expect(hit).toHaveTextContent('Hari Sharma (Father)')
    await user.click(within(hit).getByRole('button', { name: 'Join this family' }))
    expect(screen.getByText('From the Sharma family')).toBeInTheDocument()
    expect(screen.getByLabelText('Use Hari Sharma as a guardian')).toBeChecked()

    await fillChild(user)
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    expect(createStudent).toHaveBeenCalledWith(expect.objectContaining({ contactInfo: expect.objectContaining({ address: { city: 'Lalitpur' } }) }))
    await waitFor(() => expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-1', data: { studentId: 'new-1' } }))
    expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-1', data: { studentId: 'sib' } })
  })

  it('says so and offers Finish admission when the enrollment fails after the student is made', async () => {
    createEnrollment.mockRejectedValue(new Error('Grade is full'))
    search = { sibling: 'sib' }
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    const alert = await screen.findByText('The student was saved but not enrolled.')
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Grade is full')
    expect(screen.getByRole('link', { name: 'Finish admission' })).toHaveAttribute('href', '/students/new?finish=new-1')
  })

  it('asks for a phone when the joined family has none, fills the parents, and then unlocks Admit', async () => {
    sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: undefined as unknown as string, isPrimary: true }]
    search = { sibling: 'sib' }
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    expect(screen.getByLabelText("Father's name")).toHaveValue('Hari Sharma')
    expect(admit()).toBeDisabled()
    await user.type(screen.getByLabelText('Phone for Hari Sharma'), '9841222222')
    await waitFor(() => expect(admit()).toBeEnabled())
    sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true }]
  })
})
