/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { ImportStudentsPage } from '../ImportStudentsPage'

let archetype = 'GENERIC'
const apiGet = vi.fn()
const apiPost = vi.fn()
const apiPut = vi.fn()
const preview = vi.fn()
const start = vi.fn()
const download = vi.fn()
const parseRegister = vi.fn()
let registerJob: unknown = undefined

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: s, ...rest }: { children: ReactNode; to: string; search?: Record<string, string> }) => (
    <a href={`${to}${s && Object.keys(s).length ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPut: (...a: unknown[]) => apiPut(...a),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype }) }))
const canCreate = vi.hoisted(() => ({ value: true }))
const who = vi.hoisted(() => ({ role: 'Principal' }))
vi.mock('@edforge/abac', async () => ({
  useResourcePermissions: () => ({ create: canCreate.value }),
  ABACContext: (await import('react')).createContext({
    get user() {
      return { id: 'u1', globalRole: 'User', assignments: { 'school-1': who.role } }
    },
  }),
}))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({ ...(await importOriginal<object>()), getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/school/classrooms', () => ({ downloadCsv: (...a: unknown[]) => download(...a) }))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083' } }),
  useSchoolProfile: () => ({ data: { emisSchoolCode: '123456789' } }),
}))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: ['1', '2', '3', '4', '5', '6'].map((value) => ({ value })) }) }))
vi.mock('../../../../hooks/useStudents', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useStudents')),
  usePreviewIemisImport: () => ({ mutateAsync: preview }),
  useStartIemisImport: () => ({ mutateAsync: start }),
  useIemisImportJob: () => ({ data: registerJob }),
}))
vi.mock('../../../students/iemis/iemis-parser', () => ({ parseIemisXlsx: (...a: unknown[]) => parseRegister(...a) }))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    today: '2026-11-18',
    students: [
      { studentId: 'p', firstName: 'Priya', lastName: 'Adhikari', currentGradeLevel: '6', status: 'active', studentNumber: 'S-267', dateOfBirth: '2015-08-28' },
      { studentId: 'm', firstName: 'Manisha', lastName: 'Chaudhary', currentGradeLevel: '4', status: 'withdrawn', studentNumber: 'S-253', dateOfBirth: '2017-02-14' },
    ],
  }),
}))

const TEMPLATE = 'First name,Last name,Birthday,Gender,Grade,Reporting ID,Guardian name,Guardian phone,Guardian email'
const FILE = `${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,Grade 6,,Ram Shrestha,9841000000,\nAnjali,Tamang,2017-02-01,F,4,,,,\nPriya,Adhikari,2015-08-28,F,6,,,,\n,,,,,,,,\nKabita,Rai,2011-07-19,F,Class 9,,,,`
const SENT = [
  { firstName: 'Sujal', lastName: 'Shrestha', birthDate: '2014-12-19', gender: 'male', gradeLevel: '6', guardianName: 'Ram Shrestha', guardianPhone: '9841000000' },
  { firstName: 'Anjali', lastName: 'Tamang', birthDate: '2017-02-01', gender: 'female', gradeLevel: '4' },
  { firstName: 'Priya', lastName: 'Adhikari', birthDate: '2015-08-28', gender: 'female', gradeLevel: '6' },
  { firstName: '', lastName: '', birthDate: '', gender: '', gradeLevel: '' },
  { firstName: 'Kabita', lastName: 'Rai', birthDate: '2011-07-19', gender: 'female', gradeLevel: '' },
]
type Row = { row: number; outcome: string; studentId?: string; reasons: Array<Record<string, unknown>> }
const ROWS: Row[] = [
  { row: 1, outcome: 'new', reasons: [] },
  { row: 2, outcome: 'new', reasons: [] },
  { row: 3, outcome: 'skip', studentId: 'p', reasons: [{ code: 'already_here', message: 'Same name and birthday', studentIds: ['p'] }] },
  { row: 4, outcome: 'skip', reasons: [{ code: 'empty_row', message: 'The row is empty' }] },
  { row: 5, outcome: 'fix', reasons: [{ code: 'grade_required', field: 'gradeLevel', message: 'Grade level is required' }] },
]
const count = (rows: Row[], outcome: string) => rows.filter((r) => r.outcome === outcome).length
const result = (dryRun: boolean, rows = ROWS) => ({
  dryRun,
  imported: dryRun ? 0 : count(rows, 'new'),
  enrolled: 0,
  skipped: count(rows, 'skip'),
  errors: [],
  rows,
  counts: { new: count(rows, 'new'), update: count(rows, 'update'), fix: count(rows, 'fix'), skip: count(rows, 'skip') },
})
const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', path: '/academics/students/import', ...data } } as AxiosResponse)

let mappings: unknown[] = []
let jobs: unknown[] = []
let job: unknown = undefined

function csv(name: string, body: string) {
  const f = new File([body], name, { type: 'text/csv' })
  Object.defineProperty(f, 'arrayBuffer', { value: async () => new TextEncoder().encode(body).buffer })
  return f
}

function page() {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <ImportStudentsPage />
    </QueryClientProvider>
  )
}

const importCalls = () => apiPost.mock.calls.filter(([url]) => url === '/academics/students/import')

beforeEach(() => {
  archetype = 'GENERIC'
  registerJob = undefined
  mappings = []
  jobs = []
  job = undefined
  for (const m of [apiGet, apiPost, apiPut, preview, start, download, parseRegister]) m.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/academics/schools/school-1/import-mappings') return { items: mappings }
    if (url === '/academics/students/import/jobs') return { items: jobs }
    if (url.startsWith('/academics/students/import/jobs/')) return job
    throw new Error(`unexpected GET ${url}`)
  })
  apiPost.mockImplementation(async (_url: string, body: { dryRun?: boolean; background?: boolean }) =>
    body.background ? { jobId: 'job-1', status: 'queued', totalRows: 5, schoolId: 'school-1', enrollInAcademicYearId: 'y83' } : result(!!body.dryRun),
  )
  apiPut.mockResolvedValue({ source: 'other', columns: {}, updatedBy: 'u', updatedAt: '2026-11-24T00:00:00Z' })
})

describe('ImportStudentsPage', () => {
  it('offers the template and other files (no register outside its archetype), and downloads the template', async () => {
    const user = userEvent.setup()
    render(page())
    const sources = within(screen.getByRole('radiogroup', { name: 'Where the list comes from' })).getAllByRole('radio').map((r) => r.querySelector('b')?.textContent)
    expect(sources).toEqual(['EdForge template', 'Another system'])
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.click(screen.getByRole('button', { name: 'Download template' }))
    expect(download.mock.calls[0][0].split('\n')[0]).toBe(TEMPLATE)
  })

  it("dry-runs the file on the server, shows each row's outcome with the server's reasons, then imports at once", async () => {
    const user = userEvent.setup()
    render(page())
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.upload(screen.getByTestId('import-file'), csv('students.csv', FILE))

    const summary = await screen.findByRole('group', { name: 'Rows by what will happen' })
    expect(importCalls()).toEqual([['/academics/students/import', { students: SENT, schoolId: 'school-1', dryRun: true }]])
    expect(within(summary).getAllByRole('button').map((b) => b.querySelector('b')?.textContent)).toEqual(['2', '1', '2'])
    expect(screen.getByText('Already here as S-267')).toBeInTheDocument()
    expect(screen.getByText('“Class 9” is not one of your grades')).toBeInTheDocument()

    await user.click(within(summary).getByRole('button', { name: /Needs a fix/ }))
    expect(screen.getByRole('table', { name: 'Rows: Needs a fix' }).querySelectorAll('tbody tr')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Download the 1 row to fix' }))
    expect(download.mock.calls[0][0]).toContain('6,Kabita Rai,“Class 9” is not one of your grades')

    await user.click(screen.getByRole('button', { name: 'Import 2 students' }))
    expect(importCalls().at(-1)).toEqual(['/academics/students/import', { students: SENT, schoolId: 'school-1' }])
    expect(await screen.findByText('2 students added')).toBeInTheDocument()
    expect(screen.getByText('2 already here, left as they are')).toBeInTheDocument()
    expect(screen.getByText('Row 6: “Class 9” is not one of your grades')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review sibling suggestions' })).toHaveAttribute('href', '/students?tab=families')
  })

  it('shows returning students and codes it does not know in the same table', async () => {
    apiPost.mockResolvedValue(
      result(true, [
        { row: 1, outcome: 'new', reasons: [{ code: 'repeated_in_file', message: 'The same child as row 3', otherRow: 3 }] },
        { row: 2, outcome: 'update', studentId: 'm', reasons: [{ code: 'returning_student', message: 'A student who left', studentIds: ['m'] }] },
        { row: 3, outcome: 'new', reasons: [] },
        { row: 4, outcome: 'skip', reasons: [{ code: 'empty_row', message: 'The row is empty' }] },
        { row: 5, outcome: 'fix', reasons: [{ code: 'something_new', message: 'A rule the page does not know yet' }] },
      ]),
    )
    const user = userEvent.setup()
    render(page())
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.upload(screen.getByTestId('import-file'), csv('students.csv', FILE))
    const summary = await screen.findByRole('group', { name: 'Rows by what will happen' })
    expect(within(summary).getByRole('button', { name: /Returning/ })).toHaveTextContent('1')
    expect(screen.getByText('Same child as row 4')).toBeInTheDocument()
    expect(screen.getByText('Left as S-253: re-enrolled into this year')).toBeInTheDocument()
    expect(screen.getByText('A rule the page does not know yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 3 students' })).toBeEnabled()
  })

  it('checks again for the year when admitting, and imports as a background job it follows to the end', async () => {
    const user = userEvent.setup()
    render(page())
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.upload(screen.getByTestId('import-file'), csv('students.csv', FILE))
    await screen.findByRole('group', { name: 'Rows by what will happen' })

    await user.click(screen.getByLabelText('Admit new students into 2083 in their grade'))
    await waitFor(() => expect(importCalls().at(-1)).toEqual(['/academics/students/import', { students: SENT, schoolId: 'school-1', enrollInAcademicYearId: 'y83', dryRun: true }]))
    expect(await screen.findByText(/imports in the background/)).toBeInTheDocument()

    job = { jobId: 'job-1', schoolId: 'school-1', status: 'succeeded', totalRows: 5, studentsCreated: 2, studentsEnrolled: 2, failed: 1, skipped: 2, createdAt: '2026-11-24T00:00:00Z', rowOutcomes: ROWS }
    await user.click(await screen.findByRole('button', { name: 'Import 2 students' }))
    expect(importCalls().at(-1)).toEqual(['/academics/students/import', { students: SENT, schoolId: 'school-1', enrollInAcademicYearId: 'y83', background: true }])
    expect(await screen.findByText('2 students added')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/students/import/jobs/job-1', { schoolId: 'school-1' })
    expect(screen.getByText('2 admitted into 2083')).toBeInTheDocument()
    expect(screen.getByText('1 row could not be added')).toBeInTheDocument()
    expect(screen.getByText('Row 6: “Class 9” is not one of your grades')).toBeInTheDocument()
  })

  it('says why the check failed, in plain words, and tries again', async () => {
    apiPost.mockRejectedValueOnce(envelope(400, { code: 'IMPORT_ENROLL_NEEDS_BACKGROUND', message: 'Enrolling on import runs as a background job; send background: true' }))
    const user = userEvent.setup()
    render(page())
    await user.click(screen.getByRole('radio', { name: /EdForge template/ }))
    await user.upload(screen.getByTestId('import-file'), csv('students.csv', FILE))
    expect(await screen.findByText("The rows couldn't be checked: Admitting students into the year runs in the background. Import again.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 0 students' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('group', { name: 'Rows by what will happen' })).toBeInTheDocument()
  })

  it('matches another system from its saved columns and goes straight to the check', async () => {
    mappings = [{ source: 'other', columns: { fullName: 'Pupil', dateOfBirth: 'Born on', gender: 'Sex', gradeLevel: 'Std' }, updatedBy: 'u', updatedAt: '2026-11-20T00:00:00Z' }]
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    const user = userEvent.setup()
    render(page())
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/import-mappings'))
    await user.click(screen.getByRole('radio', { name: /Another system/ }))
    await user.upload(screen.getByTestId('import-file'), csv('list.csv', 'Pupil,Born on,Sex,Std\nRam Bahadur Thapa,2015-01-01,M,3'))
    expect(await screen.findByRole('group', { name: 'Rows by what will happen' })).toBeInTheDocument()
    expect(screen.getByText(/matched from your saved columns/)).toBeInTheDocument()
    expect(importCalls()[0][1]).toMatchObject({ students: [{ firstName: 'Ram Bahadur', lastName: 'Thapa', birthDate: '2015-01-01', gender: 'male', gradeLevel: '3' }], dryRun: true })
  })

  it('asks to match columns for another system, waits for the needed ones, and saves the matches', async () => {
    const user = userEvent.setup()
    render(page())
    await user.click(screen.getByRole('radio', { name: /Another system/ }))
    await user.upload(screen.getByTestId('import-file'), csv('list.csv', 'Student,Born on,Sex,Class\nRam Bahadur Thapa,2015-01-01,M,3'))
    expect(await screen.findByRole('heading', { name: 'Match columns' })).toBeInTheDocument()
    expect(screen.getByText('Still needed: First name, Last name, Birthday')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check the rows' })).toBeDisabled()
    expect(screen.getByLabelText('Remember these matches for the next file')).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Column for Full name' }))
    await user.click(await screen.findByRole('option', { name: 'Student' }))
    await user.click(screen.getByRole('button', { name: 'Column for Birthday' }))
    await user.click(await screen.findByRole('option', { name: 'Born on' }))
    await user.click(screen.getByRole('button', { name: 'Check the rows' }))
    expect(apiPut).toHaveBeenCalledWith('/academics/schools/school-1/import-mappings/other', { columns: { fullName: 'Student', dateOfBirth: 'Born on', gender: 'Sex', gradeLevel: 'Class' } })
    expect(await screen.findByRole('group', { name: 'Rows by what will happen' })).toBeInTheDocument()
  })

  it('lists the latest import jobs with their status', async () => {
    jobs = [
      { jobId: 'j2', schoolId: 'school-1', status: 'running', totalRows: 600, studentsCreated: 0, studentsEnrolled: 0, failed: 0, skipped: 0, createdAt: '2026-11-24T05:00:00Z' },
      { jobId: 'j1', schoolId: 'school-1', status: 'succeeded', totalRows: 300, studentsCreated: 280, studentsEnrolled: 0, failed: 0, skipped: 20, createdAt: '2026-11-20T05:00:00Z' },
    ]
    render(page())
    const recent = await screen.findByRole('region', { name: 'Recent imports' })
    expect(apiGet).toHaveBeenCalledWith('/academics/students/import/jobs', { schoolId: 'school-1', limit: 5 })
    expect(within(recent).getByText('Importing')).toBeInTheDocument()
    expect(within(recent).getByText('280 students added')).toBeInTheDocument()
    expect(within(recent).getByText('Done')).toBeInTheDocument()
  })

  it('uses the register dry run and import job for its archetype', async () => {
    archetype = 'PABSON'
    parseRegister.mockResolvedValue({ fileName: 'register.xlsx', rowCount: 2, rows: [{ FullName: 'Sujal Shrestha', 'Student Id': '1', DOB: '2071-09-04', CurrentClass: '6' }, { FullName: 'Ritesh Yadav', 'Student Id': '2', DOB: '2090-03-31', CurrentClass: '2' }], mappedColumns: ['FullName'], extraColumns: [], missingRequired: [], detectedColumns: [], missingColumns: [] })
    preview.mockResolvedValue({ succeeded: 1, failed: 1, skipped: 0, findings: [{ row: 2, field: 'DOB', level: 'error', message: 'DOB is in the future' }], duplicates: [] })
    start.mockResolvedValue({ jobId: 'job-1' })
    const user = userEvent.setup()
    const view = render(page())
    await user.click(screen.getByRole('radio', { name: /Government student register/ }))
    await user.upload(screen.getByTestId('import-file'), csv('register.xlsx', 'x'))
    expect(await screen.findByText('DOB is in the future')).toBeInTheDocument()
    expect(preview).toHaveBeenCalledWith({ students: expect.any(Array), schoolId: 'school-1' })
    expect(importCalls()).toEqual([])
    await user.click(screen.getByLabelText('Admit new students into 2083 in their grade'))
    await user.click(screen.getByRole('button', { name: 'Import 1 student' }))
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school-1', enrollInAcademicYearId: 'y83' }))
    registerJob = { status: 'succeeded', totalRows: 2, studentsCreated: 1, studentsEnrolled: 1, failed: 1, skipped: 0 }
    view.rerender(page())
    await waitFor(() => expect(screen.getByText('1 student added')).toBeInTheDocument())
    expect(screen.getByText('1 admitted into 2083')).toBeInTheDocument()
    expect(screen.getByText('1 row could not be added')).toBeInTheDocument()
  })

  it('refuses a vice principal who holds students:create, and reads nothing', async () => {
    await initI18n().changeLanguage('en')
    who.role = 'VicePrincipal'
    apiGet.mockClear()
    try {
      render(<ImportStudentsPage />)
      expect(screen.getByRole('heading', { level: 2, name: 'Only the office imports students' })).toBeInTheDocument()
      expect(apiGet).not.toHaveBeenCalled()
    } finally {
      who.role = 'Principal'
    }
  })

  it("refuses someone who cannot add students in the review's words, under the page title, and reads nothing (FS-11)", async () => {
    await initI18n().changeLanguage('en')
    canCreate.value = false
    apiGet.mockClear()
    try {
      render(<ImportStudentsPage />)
      expect(screen.getByRole('heading', { level: 1, name: 'Import students' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 2, name: 'Only the office imports students' })).toBeInTheDocument()
      expect(screen.getByText('Your school admin can import a list, or give you access.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /template/i })).not.toBeInTheDocument()
      expect(apiGet).not.toHaveBeenCalled()
    } finally {
      canCreate.value = true
    }
  })
})
