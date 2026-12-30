/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
const addMember = vi.fn()
const createFamily = vi.fn()
const linkContact = vi.fn()
const apiGet = vi.fn()
const apiPost = vi.fn()
let flags: Record<string, boolean> = {}
let canCreateStudent = true
let classesFailed = false
let subjectClasses: Array<Record<string, unknown>> = []
const COURSES = [{ courseId: 'c-art', courseType: 'elective' }, { courseId: 'c-eng', courseType: 'required' }, { courseId: 'c-sci', courseType: 'required' }]
let courseList: { courses: Array<Record<string, unknown>>; isLoading?: boolean; isError?: boolean } = { courses: COURSES }
let personas: string[] = []

let feeCatalog: object[] = []
let billed: object[] = []
vi.mock('@edforge/finance-services', () => ({
  useFeeStructures: () => ({ data: feeCatalog }),
  useInvoices: (_school: string, filters?: { studentId?: string }) => ({ data: { items: filters?.studentId ? billed : [] }, refetch: vi.fn() }),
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
  return { ...ui, DateInput: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <ui.Input data-testid="date" value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('@edforge/abac', () => ({
  useAcadFlag: (flag: string) => flags[flag] ?? false,
  usePermission: () => canCreateStudent,
  usePersonas: () => personas,
}))
vi.mock('../../../../hooks/useCourses', () => ({ useAllSchoolCourses: () => courseList }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
const navigateApp = vi.hoisted(() => vi.fn())
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({ ...(await importOriginal<object>()), navigateApp, getSchoolContext: () => ({ resolvedSettings: { currency: 'USD', calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y27', name: '2026–27', startDate: '2026-08-24', endDate: '2027-06-11' } }),
  useGradingPeriods: () => ({ data: [] }),
  useSchoolProfile: () => ({ data: { name: 'Alder Ridge School' } }),
}))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({
    sections: classesFailed ? [] : [{ sectionId: 's4a', gradeLevel: '4', sectionNumber: 'A', keepsDailyRegister: true, primaryTeacherName: 'Angelina Turner', currentEnrollment: 17, maxEnrollment: 20 }, ...subjectClasses],
    isLoading: false,
    isError: classesFailed,
    retry: vi.fn(),
  }),
  useSectionRoster: () => ({ data: undefined }),
}))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => ({ options: ['1', '2', '3', '4'].map((value) => ({ value, label: value })) }),
}))
const sibling = {
  studentId: 'sib', firstName: 'Ethan', lastName: 'Carter', currentGradeLevel: '3', status: 'active', studentNumber: 'S-010',
  guardians: [{ guardianId: 'g1', firstName: 'Sarah', lastName: 'Carter', relationship: 'mother', phone: '9705550112', isPrimary: true, canPickup: true }],
}
const pendingStudent = { studentId: 'pend-1', firstName: 'Asha', lastName: 'Sharma', gender: 'female', dateOfBirth: '2017-05-01', currentGradeLevel: '4', status: 'pending', studentNumber: 'S-050', guardians: [{ firstName: 'Sita', lastName: 'Sharma', relationship: 'mother', phone: '9841111111', isPrimary: true, canPickup: true }] }
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({ data: studentId === 'sib' ? sibling : studentId === 'pend-1' ? pendingStudent : undefined }),
  useCheckDuplicate: () => ({ mutate: checkDuplicate }),
  useCreateStudent: () => ({ mutateAsync: createStudent }),
  useCreateEnrollment: () => ({ mutateAsync: createEnrollment }),
  useAdmitStudent: () => ({ mutateAsync: admitStudent }),
  useLinkSharedContact: () => ({ mutateAsync: linkContact }),
}))
vi.mock('../ReEnrollDialog', () => ({
  ReEnrollDialog: ({ studentId, name }: { studentId: string; name: string }) => <div role="dialog" aria-label="Re-enroll">{`${studentId} ${name}`}</div>,
}))
vi.mock('../../../../hooks/useFamily', () => ({
  useStudentFamily: () => ({ data: { family: null, siblings: [] }, isError: false, refetch: vi.fn() }),
  useCreateFamily: () => ({ mutateAsync: createFamily }),
  useAddFamilyMember: () => ({ mutateAsync: addMember }),
}))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({ students: [sibling], familyOf: new Map(), classroomsOf: new Map(), familiesOn: true, today: '2026-11-18', loading: { roster: false, families: false } }),
}))

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, ...data } } as AxiosResponse)

const phoneHit = {
  items: [
    {
      family: null,
      matchedOn: ['guardian_phone'],
      children: [{ studentId: 'sib', firstName: 'Ethan', lastName: 'Carter', gradeLevel: '3', status: 'active' }],
      guardians: [{ key: 'k', firstName: 'Sarah', lastName: 'Carter', phone: '9705550112', students: [{ studentId: 'sib', relationship: 'mother' }] }],
    },
  ],
}

beforeEach(() => {
  initI18n()
  search = {}
  flags = {}
  canCreateStudent = true
  classesFailed = false
  subjectClasses = []
  courseList = { courses: COURSES }
  personas = []
  for (const m of [navigate, createStudent, createEnrollment, admitStudent, checkDuplicate, addMember, createFamily, linkContact, apiGet, apiPost]) m.mockReset()
  vi.mocked(toast.error).mockReset()
  checkDuplicate.mockImplementation((_p, o: { onSuccess: (r: unknown) => void }) => o.onSuccess({ matches: [] }))
  apiGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('/families/search') ? { items: [] } : {}))
  createStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099' })
  admitStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099', enrollmentId: 'e1', outcome: 'admitted' })
  createEnrollment.mockResolvedValue({ enrollmentId: 'e1' })
  addMember.mockResolvedValue(undefined)
  apiPost.mockResolvedValue(undefined)
})

type User = ReturnType<typeof userEvent.setup>

const show = () => render(<QueryClientProvider client={new QueryClient()}><AddStudentPage /></QueryClientProvider>)
const admit = () => screen.getByRole('button', { name: /^Admit / })
/** A step still to do opens from its head; the current one is already open. */
async function open(user: User, title: string) {
  const head = screen.queryByRole('button', { name: title })
  if (head) return user.click(head)
  const answered = screen.queryByRole('heading', { name: title })?.closest('section')
  const edit = answered && within(answered).queryByRole('button', { name: 'Edit' })
  if (edit) await user.click(edit)
}

async function newFamily(user: User) {
  await user.type(screen.getByLabelText("Parent's mobile"), '9841111111')
  await user.type(await screen.findByLabelText("Mother's name"), 'Sita Sharma')
}

async function child(user: User) {
  await open(user, 'Child')
  await user.type(screen.getByLabelText('Given name'), 'Asha')
  await user.clear(screen.getByLabelText('Family name'))
  await user.type(screen.getByLabelText('Family name'), 'Sharma')
  await user.click(screen.getByRole('radio', { name: 'Girl' }))
  await user.type(screen.getByTestId('date'), '2017-05-01')
}

async function section(user: User) {
  await open(user, 'Class and section')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Grade' }), '4')
  await user.click(screen.getByRole('button', { name: /Angelina Turner/ }))
}

async function ready(user: User) {
  await newFamily(user)
  await child(user)
  await section(user)
  await waitFor(() => expect(admit()).toBeEnabled())
}

describe('Admit a student', () => {
  it("keeps the family step open while a parent's name is typed, after the number was looked up", async () => {
    const user = userEvent.setup()
    show()
    await user.type(screen.getByLabelText("Parent's mobile"), '9841111111')
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', expect.anything()))
    const mother = screen.getByLabelText("Mother's name")
    await user.type(mother, 'Sita Sharma')
    expect(mother).toHaveValue('Sita Sharma')
    // The next step is already open below, so its field can be gone to directly.
    await user.click(screen.getByLabelText('Given name'))
    expect(screen.queryByLabelText("Mother's name")).not.toBeInTheDocument()
  })

  it('moves on when the typed field is left for blank page, even a focusable one', async () => {
    const user = userEvent.setup()
    render(<main tabIndex={-1}><p>Blank page</p><QueryClientProvider client={new QueryClient()}><AddStudentPage /></QueryClientProvider></main>)
    await user.type(screen.getByLabelText("Parent's mobile"), '9841111111')
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', expect.anything()))
    await user.type(screen.getByLabelText("Mother's name"), 'Sita Sharma')
    await user.click(screen.getByText('Blank page'))
    await waitFor(() => expect(screen.queryByLabelText("Mother's name")).not.toBeInTheDocument())
  })

  it('stays open for a tap on a control that takes no focus, as on iPhone', async () => {
    const user = userEvent.setup()
    show()
    await user.type(screen.getByLabelText("Parent's mobile"), '9841111111')
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families/search', expect.anything()))
    const mother = screen.getByLabelText("Mother's name")
    await user.type(mother, 'Sita Sharma')
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Class and section' }))
    fireEvent.blur(mother)
    expect(screen.getByLabelText("Mother's name")).toBeInTheDocument()
  })

  it('says on the phone, where the list is hidden, that a transfer still owes school records', async () => {
    flags = { acadStudentDocuments: true }
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const user = userEvent.setup()
    show()
    await ready(user)
    await open(user, 'Child')
    await user.click(screen.getByRole('radio', { name: /From another school/ }))
    await user.click(admit())
    expect(await screen.findByRole('heading', { name: 'Asha Sharma is in Grade 4 A' })).toBeInTheDocument()
    expect(screen.getByText(/The school records from the last school are owed\./)).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('says which health note is too long for the record, and keeps Admit locked until it is shortened', async () => {
    const user = userEvent.setup()
    show()
    await ready(user)
    await open(user, 'Health')
    await user.type(screen.getByLabelText('Allergies'), 'peanut '.repeat(16))
    expect(screen.getByRole('alert')).toHaveTextContent('over 100 characters')
    expect(screen.getByText('Shorten the health notes to admit')).toBeInTheDocument()
    expect(admit()).toBeDisabled()
    await user.clear(screen.getByLabelText('Allergies'))
    await user.type(screen.getByLabelText('Allergies'), 'Peanuts, penicillin')
    expect(admit()).toBeEnabled()
  })

  it('keeps Admit locked, with the reason beside it, until the family, the child and a section are answered', async () => {
    const user = userEvent.setup()
    show()
    expect(admit()).toBeDisabled()
    expect(screen.getByText('Next: the family')).toBeInTheDocument()
    await ready(user)
    await user.click(admit())
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(1))
    const { yearId, body } = admitStudent.mock.calls[0][0]
    expect(yearId).toBe('y27')
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.student).toMatchObject({ firstName: 'Asha', lastName: 'Sharma', currentGradeLevel: '4', guardians: [expect.objectContaining({ firstName: 'Sita', relationship: 'mother', phone: '9841111111', isPrimary: true, canPickup: false })] })
    expect(body.enrollment).toMatchObject({ gradeLevel: '4', enrollmentType: 'new' })
    expect(body).not.toHaveProperty('family')
    expect(apiPost).toHaveBeenCalledWith('/academics/sections/s4a/students?schoolId=school-1', { studentId: 'new-1' })
    expect(await screen.findByRole('heading', { name: 'Asha Sharma is in Grade 4 A' })).toBeInTheDocument()
    // The finished card keeps its back: who to call if it is found.
    expect((await screen.findAllByText('Sita Sharma, mother')).length).toBeGreaterThan(0)
  })

  it('admits nobody past classes that could not be read, and says so in the step', async () => {
    classesFailed = true
    const user = userEvent.setup()
    show()
    await newFamily(user)
    await child(user)
    await open(user, 'Class and section')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Grade' }), '4')
    expect(screen.getByRole('alert')).toHaveTextContent("Seats in Grade 4 couldn't be checked.")
    expect(await screen.findByText('Next: choose a section')).toBeInTheDocument()
    expect(admit()).toBeDisabled()
  })

  it('names a family name that was passed over, under its field and beside Admit', async () => {
    const user = userEvent.setup()
    show()
    await newFamily(user)
    await open(user, 'Child')
    await user.type(screen.getByLabelText('Given name'), 'Asha')
    await user.clear(screen.getByLabelText('Family name'))
    await user.type(screen.getByTestId('date'), '2017-05-01')
    expect(screen.getByText('Add the family name as it is on the birth certificate.')).toBeInTheDocument()
    // The footer waits for the family search, which starts 400ms after the number is typed.
    expect(await screen.findByText('Add the family name to admit')).toBeInTheDocument()
    expect(admit()).toBeDisabled()
  })

  it('finds the family by the number, links the sibling only when told to, and shares one fee family', async () => {
    apiGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('/families/search') ? phoneHit : {}))
    createFamily.mockResolvedValue({ id: 'fam-1' })
    const user = userEvent.setup()
    show()
    await user.type(screen.getByLabelText("Parent's mobile"), '9705550112')
    expect(await screen.findByText("This number is Sarah Carter's")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Link as Ethan's sibling" }))
    await child(user)
    await section(user)
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(1))
    expect(admitStudent.mock.calls[0][0].body.family).toEqual({ create: { name: 'Sharma family', primaryContact: { name: 'Sarah Carter', phone: '9705550112' } } })
  })

  it('never prints the number of a parent marked no contact, in the summary or on the ID card', async () => {
    const own = sibling.guardians
    sibling.guardians = [...own, { guardianId: 'g2', firstName: 'Dale', lastName: 'Carter', relationship: 'father', phone: '9705550188', isPrimary: false, canPickup: false, contactRestricted: true } as never]
    const [mother] = phoneHit.items[0]!.guardians
    apiGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('/families/search') ? { items: [{ ...phoneHit.items[0], guardians: [{ ...mother, firstName: 'Dale', phone: '9705550188', contactRestricted: true }] }] } : {}))
    try {
      const user = userEvent.setup()
      show()
      await user.type(screen.getByLabelText("Parent's mobile"), '9705550188')
      expect(await screen.findByText("This number is Dale Carter's")).toBeInTheDocument()
      expect(screen.getByText('Contact restricted')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: "Link as Ethan's sibling" }))
      await child(user)
      await section(user)
      // The box keeps what was typed; nothing else on the page repeats it.
      expect(document.body.textContent).not.toContain('9705550188')
      await waitFor(() => expect(admit()).toBeEnabled())
      expect(document.body.textContent).not.toContain('9705550188')
    } finally {
      sibling.guardians = own
    }
  })

  it('a duplicate the server refuses can be admitted anyway, with a new request id', async () => {
    admitStudent.mockRejectedValueOnce(envelope(409, { code: 'ADMISSION_POSSIBLE_DUPLICATE', message: 'x', meta: { matches: [{ studentId: 'here', status: 'active' }] } }))
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    await user.click(await screen.findByRole('button', { name: 'Admit as a new child' }))
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(2))
    expect(admitStudent.mock.calls[1][0].body.confirmNewStudent).toBe(true)
    expect(admitStudent.mock.calls[1][0].body.requestId).not.toBe(admitStudent.mock.calls[0][0].body.requestId)
  })

  it('says why it could not admit, keeps everything typed, and a retry after a timeout keeps its request id', async () => {
    admitStudent.mockRejectedValueOnce(new AxiosError('timeout', 'ECONNABORTED'))
    admitStudent.mockRejectedValueOnce(envelope(404, { code: 'FAMILY_NOT_FOUND', message: 'No such family', meta: {} }))
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent("Couldn't admit Asha."))
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(2))
    expect(admitStudent.mock.calls[1][0].body.requestId).toBe(admitStudent.mock.calls[0][0].body.requestId)
    await open(user, 'Child')
    expect(screen.getByLabelText('Given name')).toHaveValue('Asha')
  })

  it('keeps health: an allergy typed at admission is saved with the student', async () => {
    const user = userEvent.setup()
    show()
    await ready(user)
    await open(user, 'Health')
    await user.type(screen.getByLabelText('Allergies'), 'Peanuts, Dust')
    await user.click(admit())
    await waitFor(() => expect(admitStudent).toHaveBeenCalled())
    expect(admitStudent.mock.calls[0][0].body.student.medicalInfo).toEqual({ allergies: ['Peanuts', 'Dust'] })
  })

  it('finishing a pending student enrolls its record', async () => {
    search = { finish: 'pend-1' }
    const user = userEvent.setup()
    show()
    await section(user)
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    await waitFor(() => expect(createEnrollment).toHaveBeenCalledWith(expect.objectContaining({ studentId: 'pend-1', academicYearId: 'y27', gradeLevel: '4' })))
    expect(admitStudent).not.toHaveBeenCalled()
  })

  it('never fills the mobile box with a no-contact guardian listed first', async () => {
    search = { finish: 'pend-1' }
    const saved = pendingStudent.guardians
    pendingStudent.guardians = [
      { firstName: 'Ram', lastName: 'Sharma', relationship: 'father', phone: '9842222222', isPrimary: true, contactRestricted: true },
      { ...saved[0], isPrimary: false },
    ] as typeof saved
    try {
      const user = userEvent.setup()
      show()
      await open(user, 'Family')
      await waitFor(() => expect(screen.getByLabelText("Parent's mobile")).toHaveValue('9841111111'))
      expect(screen.queryByText(/9842222222/)).not.toBeInTheDocument()
    } finally {
      pendingStudent.guardians = saved
    }
  })

  it('refuses in the review words instead of the form without students:create', () => {
    canCreateStudent = false
    show()
    expect(screen.queryByLabelText("Parent's mobile")).not.toBeInTheDocument()
  })

  describe('documents', () => {
    beforeEach(() => {
      FakeXhr.reset()
      vi.stubGlobal('XMLHttpRequest', FakeXhr)
    })
    afterEach(() => vi.unstubAllGlobals())

    it('offers no papers or photo while acadStudentDocuments is off', () => {
      show()
      expect(screen.queryByRole('button', { name: 'Papers' })).not.toBeInTheDocument()
    })

    it('uploads the chosen birth certificate once admitted and keeps the admission when it is refused', async () => {
      flags = { acadStudentDocuments: true }
      apiPost.mockImplementation((url: string) => url.includes('/documents') ? Promise.reject(envelope(409, { code: 'STUDENT_DOCUMENTS_DISABLED', message: 'off', meta: {} })) : Promise.resolve(undefined))
      const user = userEvent.setup()
      const view = show()
      await ready(user)
      await open(user, 'Papers')
      await user.upload(view.container.querySelector('#admit-file-birth_certificate') as HTMLInputElement, fileOf('birth.pdf', 'application/pdf'))
      await user.click(admit())
      const docs = await screen.findByRole('list', { name: 'Admit a student' })
      expect(await within(docs).findByText('Student documents are not turned on for this school yet.')).toBeInTheDocument()
      expect(FakeXhr.sent).toHaveLength(0)
    })
  })

  it('quotes no amount before admission, then states the total of the bill the server made', async () => {
    feeCatalog = [{ id: 'tuition', name: 'Tuition', amount: 3600, isActive: true, autoApplyOnEnrollment: true, gradeLevels: [] }]
    billed = [{ billingPeriod: 'Enrollment', status: 'issued', grandTotal: 3942, lineItems: [{ description: 'Tuition' }] }]
    const user = userEvent.setup()
    show()
    await ready(user)
    expect(screen.getByText('Bill made on admission, with tax and discounts')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/3,600|3,942/)
    await user.click(admit())
    expect(await screen.findByText(/First charges .*3,942/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/3,600/)
    feeCatalog = []
    billed = []
  })

  it('says what the admission set up, prints the card, and claims a link only when the sibling joined', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    apiGet.mockImplementation((url: string) => Promise.resolve(url.endsWith('/families/search') ? phoneHit : {}))
    admitStudent.mockResolvedValue({ studentId: 'new-1', studentNumber: 'S-099', enrollmentId: 'e1', familyId: 'fam-1', outcome: 'admitted' })
    const user = userEvent.setup()
    show()
    await user.type(screen.getByLabelText("Parent's mobile"), '9705550112')
    await user.click(await screen.findByRole('button', { name: "Link as Ethan's sibling" }))
    await child(user)
    await section(user)
    expect(screen.getByText('Grade 4 A · Angelina Turner, homeroom teacher · 18 of 20 after this')).toBeInTheDocument()
    await waitFor(() => expect(admit()).toBeEnabled())
    addMember.mockRejectedValue(new Error('refused'))
    await user.click(admit())
    expect(await screen.findByRole('heading', { name: 'Asha Sharma is in Grade 4 A' })).toBeInTheDocument()
    expect(screen.getByText("In tomorrow's attendance · 4 A")).toBeInTheDocument()
    expect(screen.queryByText('Linked with Ethan Carter')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Print ID card' }))
    expect(print).toHaveBeenCalled()
    expect(document.querySelector('body > .sp-print-only')).not.toBeNull()
    vi.unstubAllGlobals()
  })

  it('lets a parent collect the child only once the office has ticked them', async () => {
    const user = userEvent.setup()
    show()
    await newFamily(user)
    const box = screen.getByRole('checkbox', { name: 'Sita Sharma, Mother' })
    expect(box).not.toBeChecked()
    expect(screen.getByText('No one is ticked, so no one may collect the child. You can add it later on the record.')).toBeInTheDocument()
    await user.click(box)
    await child(user)
    await section(user)
    expect(await screen.findByText(/May collect: Sita Sharma/)).toBeInTheDocument()
    await user.click(admit())
    await waitFor(() => expect(admitStudent).toHaveBeenCalledTimes(1))
    expect(admitStudent.mock.calls[0][0].body.student.guardians).toEqual([expect.objectContaining({ firstName: 'Sita', canPickup: true })])
  })

  it('puts the child in every class of the section, leaves electives, and names what it could not join', async () => {
    subjectClasses = [
      { sectionId: 'eng4a', courseId: 'c-eng', courseName: 'English', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'sci4a', courseId: 'c-sci', courseName: 'Science', gradeLevel: '4', sectionNumber: '4A' },
      { sectionId: 'art4a', courseId: 'c-art', courseName: 'Art', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'eng4b', courseId: 'c-eng', courseName: 'English', gradeLevel: '4', sectionNumber: 'B' },
    ]
    apiPost.mockImplementation((url: string) => (url.includes('sci4a') ? Promise.reject(new Error('full')) : Promise.resolve(undefined)))
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    expect(await screen.findByText(/Not added to Science\. Add them from the class\./)).toBeInTheDocument()
    expect(apiPost.mock.calls.map((c) => c[0]).filter((u) => String(u).includes('/sections/')).map((u) => String(u).split('/')[3])).toEqual(['s4a', 'eng4a', 'sci4a'])
  })

  const classesJoined = () => apiPost.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/sections/')).map((u) => u.split('/')[3])

  it('adds only the register class when the courses could not be read, and names the rest', async () => {
    courseList = { courses: [], isError: true }
    subjectClasses = [
      { sectionId: 'eng4a', courseId: 'c-eng', courseName: 'English', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'art4a', courseId: 'c-art', courseName: 'Art', gradeLevel: '4', sectionNumber: 'A' },
    ]
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    expect(await screen.findByText(/Not added to English, Art\. Add them from the class\./)).toBeInTheDocument()
    expect(classesJoined()).toEqual(['s4a'])
  })

  it('leaves optional, honors and remedial classes, and names a class whose course is unknown', async () => {
    courseList = { courses: [...COURSES, { courseId: 'c-acc', courseType: 'required', requirement: 'optional' }, { courseId: 'c-hon', courseType: 'honors' }, { courseId: 'c-rem', courseType: 'remedial' }] }
    subjectClasses = [
      { sectionId: 'eng4a', courseId: 'c-eng', courseName: 'English', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'acc4a', courseId: 'c-acc', courseName: 'Accounting', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'hon4a', courseId: 'c-hon', courseName: 'Honors Math', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'rem4a', courseId: 'c-rem', courseName: 'Reading Help', gradeLevel: '4', sectionNumber: 'A' },
      { sectionId: 'new4a', courseId: 'c-new', courseName: 'Music', gradeLevel: '4', sectionNumber: 'A' },
    ]
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    expect(await screen.findByText(/Not added to Music\. Add them from the class\./)).toBeInTheDocument()
    expect(classesJoined()).toEqual(['s4a', 'eng4a'])
  })

  // A school may never set which section keeps the register, and number its sections by subject.
  it('puts the child in the grade’s one class where no section keeps the register', async () => {
    subjectClasses = [
      { sectionId: 'eng2', courseId: 'c-eng', courseName: 'English', gradeLevel: '2', sectionNumber: '2 ENGLISH' },
      { sectionId: 'sci2', courseId: 'c-sci', courseName: 'Science', gradeLevel: '2', sectionNumber: '2-SCI' },
      { sectionId: 'art2', courseId: 'c-art', courseName: 'Art', gradeLevel: '2', sectionNumber: '2 ART' },
    ]
    const user = userEvent.setup()
    show()
    await newFamily(user)
    await child(user)
    await open(user, 'Class and section')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Grade' }), '2')
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    await waitFor(() => expect(classesJoined()).toEqual(['eng2', 'sci2']))
  })

  it('asks which class where no section keeps the register and the grade has two', async () => {
    subjectClasses = [
      { sectionId: 'eng2a', courseId: 'c-eng', courseName: 'English', gradeLevel: '2', sectionNumber: 'A' },
      { sectionId: 'eng2b', courseId: 'c-eng', courseName: 'English', gradeLevel: '2', sectionNumber: 'B' },
      { sectionId: 'sci2b', courseId: 'c-sci', courseName: 'Science', gradeLevel: '2', sectionNumber: 'B' },
    ]
    const user = userEvent.setup()
    show()
    await newFamily(user)
    await child(user)
    await open(user, 'Class and section')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Grade' }), '2')
    expect(admit()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /2 B/ }))
    await waitFor(() => expect(admit()).toBeEnabled())
    await user.click(admit())
    await waitFor(() => expect(classesJoined()).toEqual(['eng2b', 'sci2b']))
  })

  it('does not admit past a grade whose classes wait on courses that could not be read', async () => {
    courseList = { courses: [], isError: true }
    subjectClasses = [{ sectionId: 'eng2a', courseId: 'c-eng', courseName: 'English', gradeLevel: '2', sectionNumber: 'A' }]
    const user = userEvent.setup()
    show()
    await newFamily(user)
    await child(user)
    await open(user, 'Class and section')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Grade' }), '2')
    expect(admit()).toBeDisabled()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('leads from the finished page to the bus routes and the fee account', async () => {
    flags = { acadBusPages: true }
    personas = ['admin']
    const user = userEvent.setup()
    show()
    await ready(user)
    await user.click(admit())
    await user.click(await screen.findByRole('button', { name: 'Add to a bus route' }))
    expect(navigateApp).toHaveBeenLastCalledWith('/people/transport')
    await user.click(screen.getByRole('button', { name: 'Open fees' }))
    expect(navigateApp).toHaveBeenLastCalledWith('/finance/accounts/new-1')
  })
})
