/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { AxiosError, type AxiosResponse } from 'axios'
import type * as UI from '@edforge/ui'
import { toast } from 'sonner'
import { FakeXhr, fileOf } from '../../../../lib/__tests__/fake-xhr'
import { initI18n } from '@edforge/i18n'
import { AddStudentPage } from '../AddStudentPage'

let search: Record<string, unknown> = {}
const navigate = vi.fn()
const createStudent = vi.fn()
const createEnrollment = vi.fn()
const admitStudent = vi.fn()
const checkDuplicate = vi.fn()
const addMember = vi.fn().mockResolvedValue(undefined)
let recordsRefused = false
const readAgain = vi.fn()
let siblingFamily: { data?: unknown; isError: boolean; refetch: () => void }
const createFamily = vi.fn()
const linkContact = vi.fn()
const apiGet = vi.fn()
const apiPost = vi.fn()
let flags: Record<string, boolean> = {}
let canCreateStudent = true
let feeStructures: Array<Record<string, unknown>> = []
const useFeeStructuresSpy = vi.fn(() => ({ data: feeStructures }))

vi.mock('@edforge/finance-services', () => ({
  useFeeStructures: () => useFeeStructuresSpy(),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: Record<string, string> }) => (
    <a href={`${to.replace('$studentId', params?.studentId ?? '')}${s && Object.keys(s).some((k) => s[k]) ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ value, onChange, defaultYear }: { value: string; onChange: (v: string) => void; defaultYear?: number }) => <ui.Input data-testid="date" data-default-year={defaultYear} value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/abac', () => ({
  useAcadFlag: (flag: string) => flags[flag] ?? false,
  usePermission: () => canCreateStudent,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({ ...(await importOriginal<object>()), getSchoolContext: () => ({ resolvedSettings: { currency: 'NPR', calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: vi.fn() }))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' } }),
}))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => ({ options: ['1', '2', '3', '4'].map((value) => ({ value, label: value })) }),
}))
const sibling = {
  studentId: 'sib', firstName: 'Rohan', lastName: 'Sharma', currentGradeLevel: '3', status: 'active', studentNumber: 'S-010',
  guardians: [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }],
  contactInfo: { address: { city: 'Lalitpur' } },
}
const pendingStudent = { studentId: 'pend-1', firstName: 'Asha', lastName: 'Sharma', gender: 'female', dateOfBirth: '2017-05-01', currentGradeLevel: '4', status: 'pending', studentNumber: 'S-050', guardians: [{ firstName: 'Sita', lastName: 'Sharma', relationship: 'mother', phone: '9841111111', isPrimary: true }] }
vi.mock('../../../../hooks/useStudents', () => ({
  // As the server answers a school-scoped role: no record unless the read names the school.
  useStudent: ({ studentId, schoolId }: { studentId: string; schoolId?: string }) => {
    const data = !schoolId || recordsRefused ? undefined : studentId === 'sib' ? sibling : studentId === 'pend-1' ? pendingStudent : undefined
    return { data, isError: !!studentId && !data, refetch: readAgain }
  },
  useCheckDuplicate: () => ({ mutate: checkDuplicate }),
  useCreateStudent: () => ({ mutateAsync: createStudent }),
  useCreateEnrollment: () => ({ mutateAsync: createEnrollment }),
  useAdmitStudent: () => ({ mutateAsync: admitStudent }),
  useLinkSharedContact: () => ({ mutateAsync: linkContact }),
}))
vi.mock('../ReEnrollDialog', () => ({
  ReEnrollDialog: ({ studentId, name, grade, year }: { studentId: string; name: string; grade: string; year: { name: string } }) => (
    <div role="dialog" aria-label="Re-enroll">{`${studentId} ${name} ${grade} ${year.name}`}</div>
  ),
}))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, ...data } } as AxiosResponse)
vi.mock('../../../../hooks/useFamily', () => ({
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useStudentFamily: () => siblingFamily,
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
  recordsRefused = false
  siblingFamily = { data: { family: null, siblings: [] }, isError: false, refetch: vi.fn() }
  flags = {}
  canCreateStudent = true
  feeStructures = []
  useFeeStructuresSpy.mockClear()
  for (const m of [navigate, createStudent, createEnrollment, admitStudent, checkDuplicate, addMember, createFamily, linkContact, apiGet, apiPost]) m.mockReset()
  vi.mocked(toast.error).mockReset()
  checkDuplicate.mockImplementation((_p, o: { onSuccess: (r: unknown) => void }) => o.onSuccess({ matches: [] }))
  createStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099' })
  admitStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099', enrollmentId: 'e1', outcome: 'admitted' })
  createEnrollment.mockResolvedValue({ enrollmentId: 'e1' })
  addMember.mockResolvedValue(undefined)
  createFamily.mockResolvedValue({ id: 'fam-1' })
})

const admit = () => screen.getByRole('button', { name: /^Admit / })
async function confirmAdmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(admit())
  const dialog = await screen.findByRole('dialog', { name: 'Invoices that will be created' })
  await user.click(within(dialog).getByRole('button', { name: 'Confirm & admit' }))
}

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
  it('CAL-10: the date of birth opens about 10 BS years back; the start date opens on today', () => {
    render(<AddStudentPage />)
    const [dob, ...rest] = screen.getAllByTestId('date')
    // 2026-11-18 is in BS 2083.
    expect(dob).toHaveAttribute('data-default-year', '2073')
    for (const other of rest) expect(other).not.toHaveAttribute('data-default-year')
  })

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

    await confirmAdmit(user)
    expect(admitStudent).toHaveBeenCalledTimes(1)
    const { schoolId, yearId, body } = admitStudent.mock.calls[0][0]
    expect([schoolId, yearId]).toEqual(['school-1', 'y83'])
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.student).toMatchObject({ firstName: 'Asha', lastName: 'Sharma', schoolId: 'school-1', currentGradeLevel: '4' })
    expect(body.enrollment).toMatchObject({ gradeLevel: '4', enrollmentType: 'new' })
    expect(body.enrollment).not.toHaveProperty('studentId')
    expect(body).not.toHaveProperty('family')
    expect(createStudent).not.toHaveBeenCalled()
    expect(createEnrollment).not.toHaveBeenCalled()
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
    expect(screen.getByText('Matches a record we have: choose what to do')).toBeInTheDocument()
    await user.click(within(banner).getByRole('button', { name: 'Re-enroll' }))
    expect(screen.getByRole('dialog', { name: 'Re-enroll' })).toHaveTextContent('old Asha Sharma 4 2083')
    await user.click(within(banner).getByRole('button', { name: "It's a different child" }))
    await user.click(screen.getByLabelText('A twin'))
    expect(screen.getByText('No other record matches')).toBeInTheDocument()
  })

  it('neither admits nor saves while the sibling parents could not be read, and says so', async () => {
    search = { sibling: 'sib' }
    recordsRefused = true
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    expect(admit()).toBeDisabled()
    expect(screen.getByRole('button', { name: /Save as pending/ })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent("parents couldn't be read")
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(readAgain).toHaveBeenCalled()
  })

  it('does not admit a second student when the pending record could not be read', async () => {
    search = { finish: 'pend-1' }
    recordsRefused = true
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    expect(admit()).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent("record couldn't be read")
  })

  it('joins the family the sibling already has, though the school family list does not carry it', async () => {
    search = { sibling: 'sib' }
    siblingFamily.data = { family: { id: 'fam-250', name: 'Sharma family' }, siblings: [] }
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await waitFor(() => expect(admit()).toBeEnabled())
    await confirmAdmit(user)
    expect(admitStudent.mock.calls[0][0].body.family).toEqual({ familyId: 'fam-250' })
    expect(addMember).not.toHaveBeenCalled()
    expect(createFamily).not.toHaveBeenCalled()
  })

  it('does not admit while the sibling family could not be read', async () => {
    search = { sibling: 'sib' }
    siblingFamily.data = undefined
    siblingFamily.isError = true
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    expect(admit()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(siblingFamily.refetch).toHaveBeenCalled()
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
    admitStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099', enrollmentId: 'e1', familyId: 'fam-1', outcome: 'admitted' })
    await confirmAdmit(user)
    const { body } = admitStudent.mock.calls[0][0]
    expect(body.student).toMatchObject({ contactInfo: { address: { city: 'Lalitpur' } } })
    expect(body.family).toEqual({ create: { name: expect.stringMatching(/ family$/), primaryContact: { name: 'Hari Sharma', phone: '9841000000' } } })
    await waitFor(() => expect(addMember).toHaveBeenCalledWith({ familyId: 'fam-1', data: { studentId: 'sib' } }))
    expect(addMember).toHaveBeenCalledTimes(1)
    expect(createFamily).not.toHaveBeenCalled()
  })

  it('a likely duplicate refused by the server offers re-enroll, the current record, or admit as a new child', async () => {
    admitStudent.mockRejectedValueOnce(envelope(409, {
      code: 'ADMISSION_POSSIBLE_DUPLICATE',
      message: 'A record may already exist for this child: re-enroll it (reEnrollStudentId), or confirm a new student (confirmNewStudent)',
      meta: { matches: [{ studentId: 'gone', confidence: 'high', reasonCodes: ['guardian_phone'], status: 'withdrawn' }, { studentId: 'here', confidence: 'medium', reasonCodes: ['name_phone'], status: 'active' }] },
    }))
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())
    await confirmAdmit(user)
    expect(await screen.findByText('A record may already exist for this child')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open record 2' })).toHaveAttribute('href', '/students/here')
    await user.click(screen.getByRole('button', { name: 'Re-enroll record 1' }))
    expect(screen.getByRole('dialog', { name: 'Re-enroll' })).toHaveTextContent('gone earlier record 1')
    await user.click(screen.getByRole('button', { name: 'Admit as a new child' }))
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(2))
    expect(admitStudent.mock.calls[1][0].body.confirmNewStudent).toBe(true)
    expect(admitStudent.mock.calls[1][0].body.requestId).not.toBe(admitStudent.mock.calls[0][0].body.requestId)
    expect(await screen.findByRole('heading', { name: 'Welcome, Asha!' })).toBeInTheDocument()
  })

  it('says why in plain words when the server refuses the admission, and keeps the same request id for a retry', async () => {
    admitStudent.mockRejectedValueOnce(envelope(404, { code: 'FAMILY_NOT_FOUND', message: 'No such family at this school', meta: { familyId: 'f' } }))
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())
    await confirmAdmit(user)
    expect(await screen.findByText('The family was removed or changed meanwhile. Choose the family again.')).toBeInTheDocument()

    admitStudent.mockRejectedValueOnce(new AxiosError('timeout', 'ECONNABORTED'))
    await confirmAdmit(user)
    await confirmAdmit(user)
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(3))
    expect(admitStudent.mock.calls[2][0].body.requestId).toBe(admitStudent.mock.calls[1][0].body.requestId)
  })

  it('finishing a pending student enrolls its record, and says so when that fails', async () => {
    createEnrollment.mockRejectedValueOnce(new Error('Grade is full'))
    search = { finish: 'pend-1' }
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await waitFor(() => expect(admit()).toBeEnabled())
    await confirmAdmit(user)
    expect(createEnrollment).toHaveBeenCalledWith(expect.objectContaining({ studentId: 'pend-1', academicYearId: 'y83', gradeLevel: '4' }))
    expect(admitStudent).not.toHaveBeenCalled()
    const alert = await screen.findByText('The student was saved but not enrolled.')
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Grade is full')
    expect(screen.getByRole('link', { name: 'Finish admission' })).toHaveAttribute('href', '/students/new?finish=pend-1')
  })

  it('asks for a phone when the joined family has none, fills the parents, and then unlocks Admit', async () => {
    sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: undefined as unknown as string, isPrimary: true, canPickup: true }]
    search = { sibling: 'sib' }
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    expect(screen.getByLabelText("Father's name")).toHaveValue('Hari Sharma')
    expect(admit()).toBeDisabled()
    await user.type(screen.getByLabelText('Phone for Hari Sharma'), '9841222222')
    await waitFor(() => expect(admit()).toBeEnabled())
    sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }]
  })

  it('shows a no-contact guardian with the mark, no number, and no way to make them primary', async () => {
    sibling.guardians = [
      { firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true, contactRestricted: true } as never,
      { firstName: 'Sita', lastName: 'Sharma', relationship: 'mother', phone: '9841111111', isPrimary: false, canPickup: true } as never,
    ]
    search = { sibling: 'sib' }
    render(<AddStudentPage />)
    expect(await screen.findByLabelText('Use Hari Sharma as a guardian')).toBeChecked()
    expect(screen.queryByText(/9841000000/)).not.toBeInTheDocument()
    expect(screen.getByText(/9841111111/)).toBeInTheDocument()
    expect(screen.getByTitle(/contactRestrictedHint|^Contact restricted/)).toBeInTheDocument()
    const [father, mother] = screen.getAllByRole('checkbox', { name: /^Primary|students\.add\.primary/ })
    expect(father).toBeDisabled()
    expect(mother).toBeChecked()
    sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }]
  })

  it('hides the shared-guardian choice while acadSharedContacts is off', async () => {
    search = { sibling: 'sib' }
    render(<AddStudentPage />)
    expect(await screen.findByText('From the Sharma family')).toBeInTheDocument()
    expect(screen.queryByLabelText("Same people as Rohan's guardians")).not.toBeInTheDocument()
  })

  describe('with acadSharedContacts on', () => {
    const carried = [{ guardianId: 'g-sib', firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }]

    async function admitWithSharing(user: ReturnType<typeof userEvent.setup>) {
      flags = { acadSharedContacts: true }
      search = { sibling: 'sib' }
      sibling.guardians = carried
      apiGet.mockResolvedValue({ studentId: 'new-1', firstName: 'Asha', lastName: 'Sharma', guardians: [{ guardianId: 'g-new', firstName: 'Hari', lastName: 'Sharma', relationship: 'father' }] })
      render(<AddStudentPage />)
      await fillChild(user)
      await user.click(screen.getByLabelText("Same people as Rohan's guardians"))
      await waitFor(() => expect(admit()).toBeEnabled())
      await confirmAdmit(user)
    }

    it("links each carried guardian with the sibling's as one person after the admission", async () => {
      linkContact.mockResolvedValue({ contactUniqueId: 'c1', members: [], updated: 2 })
      const user = userEvent.setup()
      await admitWithSharing(user)
      await waitFor(() => expect(linkContact).toHaveBeenCalledWith([{ studentId: 'sib', guardianId: 'g-sib' }, { studentId: 'new-1', guardianId: 'g-new' }]))
      expect(apiGet).toHaveBeenCalledWith('/academics/students/new-1', { schoolId: 'school-1' })
      expect(toast.error).not.toHaveBeenCalled()
      sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }]
    })

    it('keeps the admission and says why when linking is refused', async () => {
      linkContact.mockRejectedValue(envelope(409, { code: 'SHARED_CONTACTS_DISABLED', message: 'Shared guardians are not turned on for this tenant', meta: { flag: 'acadSharedContacts' } }))
      const user = userEvent.setup()
      await admitWithSharing(user)
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The student was admitted, but the guardians couldn't be linked with the sibling's.", { description: 'Shared guardians are not turned on for this school.' }))
      expect(admitStudent).toHaveBeenCalledTimes(1)
      sibling.guardians = [{ firstName: 'Hari', lastName: 'Sharma', relationship: 'father', phone: '9841000000', isPrimary: true, canPickup: true }]
    })
  })

  describe('documents', () => {
    beforeEach(() => {
      FakeXhr.reset()
      vi.stubGlobal('XMLHttpRequest', FakeXhr)
    })
    afterEach(() => vi.unstubAllGlobals())

    async function readyToAdmit(user: ReturnType<typeof userEvent.setup>) {
      await fillChild(user)
      await user.click(screen.getByLabelText('First child at this school'))
      await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
      await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
      await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
      await waitFor(() => expect(admit()).toBeEnabled())
    }

    it('has no document tiles while acadStudentDocuments is off', () => {
      render(<AddStudentPage />)
      expect(screen.queryByLabelText('Choose the photo')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Choose the birth certificate')).not.toBeInTheDocument()
      expect(screen.getByText('Same home address')).toBeInTheDocument()
    })

    it('uploads the chosen photo once the student is admitted, with its progress on the welcome', async () => {
      flags = { acadStudentDocuments: true }
      apiPost
        .mockResolvedValueOnce({ document: { documentId: 'doc-1', documentType: 'photo' }, uploadUrl: 'https://storage.example/photo', uploadExpiresIn: 300 })
        .mockResolvedValueOnce({ documentId: 'doc-1', status: 'ready' })
      const user = userEvent.setup()
      render(<AddStudentPage />)
      await user.upload(screen.getByLabelText('Choose the photo'), fileOf('asha.jpg', 'image/jpeg', 4096))
      const chosen = screen.getByRole('list', { name: 'Chosen documents' })
      expect(within(chosen).getByText('asha.jpg')).toBeInTheDocument()
      expect(within(chosen).getByText(/Uploads once admitted/)).toBeInTheDocument()
      expect(apiPost).not.toHaveBeenCalled()

      await readyToAdmit(user)
      await confirmAdmit(user)
      expect(await screen.findByRole('heading', { name: 'Welcome, Asha!' })).toBeInTheDocument()
      await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
      expect(apiPost).toHaveBeenNthCalledWith(1, '/academics/students/new-1/documents?schoolId=school-1', { documentType: 'photo', fileName: 'asha.jpg', fileType: 'image/jpeg', fileSize: 4096 })
      expect(FakeXhr.sent[0]).toMatchObject({ method: 'PUT', url: 'https://storage.example/photo' })
      expect(apiPost).toHaveBeenNthCalledWith(2, '/academics/students/new-1/documents/doc-1/complete?schoolId=school-1')
      expect(await within(screen.getByRole('list', { name: 'Documents' })).findByText(/Uploaded/)).toBeInTheDocument()
    })

    it('refuses a photo that is not an image before anything is sent', async () => {
      flags = { acadStudentDocuments: true }
      const user = userEvent.setup({ applyAccept: false })
      render(<AddStudentPage />)
      await user.upload(screen.getByLabelText('Choose the photo'), fileOf('asha.pdf', 'application/pdf'))
      expect(within(screen.getByRole('list', { name: 'Chosen documents' })).getByText(/This kind of file can't be added/)).toBeInTheDocument()
    })

    it('keeps the admission and offers a retry when a document is refused (STUDENT_DOCUMENTS_DISABLED)', async () => {
      flags = { acadStudentDocuments: true }
      apiPost.mockRejectedValueOnce(envelope(409, { code: 'STUDENT_DOCUMENTS_DISABLED', message: 'off', meta: { flag: 'acadStudentDocuments' } }))
      const user = userEvent.setup()
      render(<AddStudentPage />)
      await user.upload(screen.getByLabelText('Choose the birth certificate'), fileOf('birth.pdf', 'application/pdf'))
      await readyToAdmit(user)
      await confirmAdmit(user)
      expect(await screen.findByRole('heading', { name: 'Welcome, Asha!' })).toBeInTheDocument()
      const docs = screen.getByRole('list', { name: 'Documents' })
      expect(await within(docs).findByText('Student documents are not turned on for this school yet.')).toBeInTheDocument()
      expect(within(docs).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(FakeXhr.sent).toHaveLength(0)
    })
  })

  it('shows server field errors under the matching field instead of bare Validation failed (#1128)', async () => {
    admitStudent.mockRejectedValueOnce(
      new AxiosError('Validation failed', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never,
        data: {
          message: 'Validation failed',
          details: [{ field: 'middleName', message: 'Middle name must be letters only' }],
        },
      } as AxiosResponse),
    )
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())

    await confirmAdmit(user)
    expect(await screen.findByText('Middle name must be letters only')).toBeInTheDocument()
    expect(screen.queryByText('Validation failed')).not.toBeInTheDocument()
  })

  it('previews auto-created invoices (lines and total) before admitting when auto-apply fees exist (#1128)', async () => {
    feeStructures = [
      { id: 'f-1', schoolId: 'school-1', name: 'Admission Fee', academicYearId: 'y83', feeType: 'admission', amount: 5000, currency: 'NPR', taxRate: 0, taxType: 'none', frequency: 'one_time', gradeLevels: ['4'], isActive: true, autoApplyOnEnrollment: true, enrollmentTypes: ['new_admission'] },
      { id: 'f-2', schoolId: 'school-1', name: 'Annual Fee', academicYearId: 'y83', feeType: 'annual', amount: 2500, currency: 'NPR', taxRate: 0, taxType: 'none', frequency: 'annual', gradeLevels: [], isActive: true, autoApplyOnEnrollment: true },
      { id: 'f-3', schoolId: 'school-1', name: 'Bus Fee', academicYearId: 'y83', feeType: 'transport', amount: 1200, currency: 'NPR', taxRate: 0, taxType: 'none', frequency: 'monthly', gradeLevels: ['4'], isActive: true, autoApplyOnEnrollment: true, assignmentMode: 'opt_in' },
    ]
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())

    await user.click(admit())
    expect(admitStudent).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog', { name: 'Invoices that will be created' })
    expect(within(dialog).getByText('Admission Fee')).toBeInTheDocument()
    expect(within(dialog).getByText('Annual Fee')).toBeInTheDocument()
    expect(within(dialog).queryByText('Bus Fee')).not.toBeInTheDocument()
    expect(within(dialog).getByText('NPR 7,500')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Confirm & admit' }))
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(1))
  })

  it('shows invoice preview with Confirm/Cancel even when no auto-apply fees exist, and Cancel creates nothing (#1144)', async () => {
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())

    await user.click(admit())
    expect(admitStudent).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog', { name: 'Invoices that will be created' })
    expect(within(dialog).getByText('No invoices will be auto-created when admitting Asha.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(admitStudent).not.toHaveBeenCalled()
  })

  it('replaces raw validator wording on Other names with a plain message (#1144)', async () => {
    admitStudent.mockRejectedValueOnce(
      new AxiosError('Validation failed', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never,
        data: {
          message: 'Validation failed',
          details: [{ field: 'middleName', message: 'middleName must be shorter than or equal to 100 characters' }],
        },
      } as AxiosResponse),
    )
    const user = userEvent.setup()
    render(<AddStudentPage />)
    await fillChild(user)
    await user.click(screen.getByLabelText('First child at this school'))
    await user.type(screen.getByLabelText('Guardian 1 first name'), 'Sita')
    await user.type(screen.getByLabelText('Guardian 1 last name'), 'Sharma')
    await user.type(screen.getByLabelText('Guardian 1 phone'), '9841111111')
    await waitFor(() => expect(admit()).toBeEnabled())

    await confirmAdmit(user)
    expect(await screen.findByText('Use 100 characters or fewer')).toBeInTheDocument()
    expect(screen.queryByText(/shorter than or equal to/)).not.toBeInTheDocument()
  })

  it("refuses in the review's words instead of the form and skips fee-structure reads when lacking students:create (#1142, FS-11)", async () => {
    await initI18n().changeLanguage('en')
    canCreateStudent = false
    render(<AddStudentPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Admit a student' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Only the office admits students' })).toBeInTheDocument()
    expect(screen.getByText('Your principal or school admin can admit a student, or give you access.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Admit / })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()
    expect(useFeeStructuresSpy).not.toHaveBeenCalled()
  })
})

