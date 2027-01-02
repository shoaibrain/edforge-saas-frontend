/// <reference types="@testing-library/jest-dom" />
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { asHostingFailure } from '@edforge/api-client/errors'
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
const navigate = vi.fn()
const parseRegister = vi.fn()
let registerJob: unknown = undefined

vi.mock('../../../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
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
const setsUpClasses = vi.hoisted(() => ({ value: false }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: canCreate.value }), useAcadFlag: () => setsUpClasses.value }))
const courses = vi.hoisted(() => ({ list: [] as { courseId: string; gradeLevels: string[] }[] }))
vi.mock('../../../../hooks/useCourses', () => ({ useAllSchoolCourses: () => ({ courses: courses.list, isLoading: false, isError: false }) }))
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
const madeClasses = vi.hoisted(() => ({ list: [] as { courseId: string; gradeLevel: string; sectionNumber: string }[] }))
vi.mock('../../../../hooks/useSections', () => ({
  sectionKeys: { lists: () => ['sections'] },
  useAllSchoolSections: (_school: string, yearId?: string) => ({
    sections: yearId ? [{ courseId: 'c4', gradeLevel: '4', sectionNumber: 'A' }, { courseId: 'c4', gradeLevel: '4', sectionNumber: 'B' }, ...madeClasses.list] : [],
    isLoading: false,
    isError: false,
  }),
}))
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
  setsUpClasses.value = false
  courses.list = []
  madeClasses.list = []
  registerJob = undefined
  mappings = []
  jobs = []
  job = undefined
  for (const m of [apiGet, apiPost, apiPut, preview, start, download, parseRegister, navigate]) m.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/academics/schools/school-1/import-mappings') return { items: mappings }
    if (url === '/academics/students/import/jobs') return { items: jobs }
    if (url.startsWith('/academics/students/import/jobs/')) return job
    throw new Error(`unexpected GET ${url}`)
  })
  apiPost.mockImplementation(async (url: string, body: { dryRun?: boolean; background?: boolean }) => {
    if (url.endsWith('/undo')) return { jobId: 'job-1', dryRun: !!body.dryRun, removed: body.dryRun ? 0 : 1, rows: [], counts: { remove: 1, keep: 1, skip: 0 }, outcomesTruncated: false }
    return body.background ? { jobId: 'job-1', status: 'queued', totalRows: 2, schoolId: 'school-1' } : result(!!body.dryRun)
  })
  apiPut.mockResolvedValue({ source: 'other', columns: {}, updatedBy: 'u', updatedAt: '2026-11-24T00:00:00Z' })
})

const drop = (body: string, name = 'students.csv') => userEvent.setup().upload(document.querySelector('input[type="file"]:not([data-testid])') as HTMLInputElement, csv(name, body))
const bodies = () => importCalls().map(([, body]) => body as { students: typeof SENT; dryRun?: boolean; background?: boolean; enrollInAcademicYearId?: string })
const finished = (over: Record<string, unknown> = {}) => ({ jobId: 'job-1', schoolId: 'school-1', status: 'succeeded', totalRows: 2, studentsCreated: 2, studentsEnrolled: 0, failed: 0, skipped: 0, createdAt: '2026-11-24T00:00:00Z', rowOutcomes: [{ row: 1, outcome: 'new', studentId: 'n1', reasons: [] }, { row: 2, outcome: 'new', studentId: 'n2', reasons: [] }], ...over })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('ImportStudentsPage', () => {
  it('brings a file or the template, with no register outside its archetype', async () => {
    const user = userEvent.setup()
    render(page())
    expect(screen.getByRole('region', { name: 'Bring your list' })).toBeInTheDocument()
    expect(screen.queryByText('Government student register')).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Download template' }))
    expect(download.mock.calls[0][0].split('\n')[0]).toBe(TEMPLATE)
  })

  it('dry-runs the file, fixes by hand only what needs it, then adds the ready rows as a background job', async () => {
    job = finished()
    render(page())
    await drop(FILE)
    const add = await screen.findByRole('button', { name: /Add 2/ })
    expect(bodies()[0]).toEqual({ students: SENT, schoolId: 'school-1', dryRun: true })
    // "Class 9" is not one of the school's grades: asked once, not fixed by hand.
    expect(screen.getByText('1 row says "Class 9". Which grade is that?')).toBeInTheDocument()
    await userEvent.click(add)
    expect(bodies().at(-1)).toEqual({ students: SENT.slice(0, 2), schoolId: 'school-1', background: true })
    expect(await screen.findByText('2 students added')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Review sibling suggestions' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/students', search: { tab: 'families' } })
    await userEvent.click(screen.getByRole('button', { name: 'Download rows left out' }))
    expect(download.mock.calls[0][0]).toContain('Kabita Rai')
  })

  it('does not add a child who may already be here, or the second of two rows for one child, until told to', async () => {
    apiPost.mockImplementationOnce(async () => result(true, [{ row: 1, outcome: 'new', reasons: [] }, { row: 2, outcome: 'new', reasons: [{ code: 'possible_duplicate', message: 'm', studentIds: ['p'] }] }, { row: 3, outcome: 'new', reasons: [{ code: 'repeated_in_file', message: 'm', otherRow: 1 }] }]))
    job = finished()
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,6,,,,\nPriya,Adhikary,2015-08-28,F,6,,,,\nSujal,Shrestha,2014-12-19,M,6,,,,`)
    expect(await screen.findByRole('button', { name: /Add 1/ })).toBeInTheDocument()
    expect(screen.getByText(/Priya Adhikary · May already be here as S-267/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add them anyway' }))
    expect(screen.getByRole('button', { name: /Add 3/ })).toBeInTheDocument()
  })

  it('asks once which of two rows for one child to keep, and sends only that one', async () => {
    apiPost.mockImplementationOnce(async () => result(true, [{ row: 1, outcome: 'new', reasons: [] }, { row: 2, outcome: 'fix', reasons: [{ code: 'repeated_in_file', message: 'm', otherRow: 1 }] }]))
    apiPost.mockImplementationOnce(async () => result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,6,,,,\nSujal,Shrestha,2014-12-19,M,6,,,9841000000,`)
    expect(await screen.findByText('2 rows are Sujal Shrestha, same birthday')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'They are two children' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Keep row 3' }))
    await waitFor(() => expect(bodies().at(-1)!.students).toHaveLength(1))
  })

  it('adds both rows once told they are two children, and still holds one who may be on the school list', async () => {
    const twin = { code: 'repeated_in_file', message: 'm', otherRow: 1 }
    const answer = (extra: Row['reasons']) => async (_url: string, body: { background?: boolean }) =>
      body.background ? { jobId: 'j1' } : result(true, [{ row: 1, outcome: 'new', reasons: [] }, { row: 2, outcome: 'new', reasons: [twin, ...extra] }])
    const file = `${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,6,,,,\nSujal,Shrestha,2014-12-19,M,6,,,9841000000,`
    job = finished()
    apiPost.mockImplementation(answer([]))
    const first = render(page())
    await drop(file)
    await userEvent.click(await screen.findByRole('button', { name: 'They are two children' }))
    await userEvent.click(await screen.findByRole('button', { name: /Add 2/ }))
    await waitFor(() => expect(bodies().filter((b) => b.background)).toHaveLength(1))
    expect(bodies().at(-1)!.students).toHaveLength(2)

    first.unmount()
    apiPost.mockImplementation(answer([{ code: 'possible_duplicate', message: 'm', studentIds: ['p'] }]))
    render(page())
    await drop(file)
    await userEvent.click(await screen.findByRole('button', { name: 'They are two children' }))
    expect(await screen.findByRole('button', { name: /Add 1/ })).toBeInTheDocument()
    expect(screen.getByText(/May already be here as S-267/)).toBeInTheDocument()
  })

  it('does not start a second import while one is still running', async () => {
    render(page())
    await drop(FILE)
    const add = await screen.findByRole('button', { name: /Add 2/ })
    jobs = [finished({ status: 'running', createdAt: new Date().toISOString() })]
    const sent = bodies().length
    await userEvent.click(add)
    expect(await screen.findByText(/still running/)).toBeInTheDocument()
    expect(bodies()).toHaveLength(sent)
  })

  it('checks again on Add, and shows a child who has since become a possible double instead of adding', async () => {
    render(page())
    await drop(FILE)
    const add = await screen.findByRole('button', { name: /Add 2/ })
    apiPost.mockImplementationOnce(async () => result(true, ROWS.map((r) => (r.row === 2 ? { ...r, reasons: [{ code: 'possible_duplicate', message: 'm', studentIds: ['p'] }] } : r))))
    await userEvent.click(add)
    expect(await screen.findByText(/list changed/)).toBeInTheDocument()
    expect(bodies().filter((b) => b.background)).toHaveLength(0)
    expect(screen.getByRole('button', { name: /Add 1/ })).toBeInTheDocument()
  })

  it('sends nothing when it cannot tell whether another import is running', async () => {
    render(page())
    await drop(FILE)
    const add = await screen.findByRole('button', { name: /Add 2/ })
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/academics/students/import/jobs') throw new Error('offline')
      return { items: [] }
    })
    await userEvent.click(add)
    expect(await screen.findByText(/nothing was sent/)).toBeInTheDocument()
    expect(bodies().filter((b) => b.background)).toHaveLength(0)
  })

  it('checks the rows again before trying the ones that failed', async () => {
    job = finished({ status: 'succeeded', studentsCreated: 1, failed: 1, rowOutcomes: [{ row: 1, outcome: 'new', studentId: 'n1', reasons: [] }, { row: 2, outcome: 'fix', reasons: [] }] })
    render(page())
    await drop(FILE)
    await userEvent.click(await screen.findByRole('button', { name: /Add 2/ }))
    const retry = await screen.findByRole('button', { name: /Try th/ })
    apiPost.mockImplementationOnce(async () => result(true, [{ row: 1, outcome: 'new', reasons: [{ code: 'possible_duplicate', message: 'm', studentIds: ['p'] }] }]))
    const sent = bodies().filter((b) => b.background).length
    await userEvent.click(retry)
    expect(await screen.findByText(/list changed/)).toBeInTheDocument()
    expect(bodies().filter((b) => b.background)).toHaveLength(sent)
  })

  it('checks again with the answer to a grade question', async () => {
    render(page())
    await drop(FILE)
    await userEvent.click(await screen.findByRole('button', { name: 'Grade 4' }))
    await waitFor(() => expect(bodies().at(-1)?.students[4].gradeLevel).toBe('4'))
  })

  it('asks whether the month comes first only when the file reads both ways', async () => {
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,03/09/2014,M,6,,,,`)
    expect(await screen.findByText('1 birthday like 03/09/2014. Is the month first?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'No, day first' }))
    await waitFor(() => expect(bodies().at(-1)?.students[0].birthDate).toBe('2014-09-03'))
  })

  it('does not let one stray day-first birthday swap the rest of the file', async () => {
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    render(page())
    const rows = ['13/02/2014', ...Array<string>(6).fill('03/09/2014')].map((d, i) => `Child${i},Shrestha,${d},M,6,,,,`)
    await drop(`${TEMPLATE}\n${rows.join('\n')}`)
    expect(await screen.findByText('7 birthdays like 03/09/2014. Is the month first?')).toBeInTheDocument()
  })

  it('asks which class a letter the school does not have means, and sends the answer only when admitting', async () => {
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }, { row: 2, outcome: 'new', reasons: [] }]))
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,4C,,,,\nAnjali,Tamang,2017-02-01,F,4 B,,,,`)
    await screen.findByRole('button', { name: /Add 2/ })
    expect(bodies().at(-1)?.students[0]).not.toHaveProperty('section')
    expect(screen.queryByText(/Which class is that/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    expect(await screen.findByText(/1 row says “4C”\. Which class is that\?/)).toBeInTheDocument()
    expect((bodies().at(-1)?.students as Record<string, string>[]).map((r) => [r.gradeLevel, r.section])).toEqual([['4', 'C'], ['4', 'B']])
    await userEvent.click(screen.getByRole('button', { name: '4 A' }))
    await waitFor(() => expect((bodies().at(-1)?.students as Record<string, string>[])[0].section).toBe('A'))
  })

  it('counts birthdays that read one way while month or day first is asked', async () => {
    apiPost.mockImplementation(async (_url: string, body: { students: typeof SENT }) =>
      result(true, body.students.map((s, i) => (s.birthDate ? { row: i + 1, outcome: 'new', reasons: [] } : { row: i + 1, outcome: 'fix', reasons: [{ code: 'birth_date_invalid', field: 'birthDate', message: 'Unreadable' }] }))),
    )
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,03/19/2014,M,6,,,,\nAnjali,Tamang,03/09/2014,F,4,,,,\nPriya,Rai,05/05/2015,F,6,,,,\nKabita,Rai,04/02/2015,F,6,,,,\nManoj,Rai,01/02/2015,M,6,,,,\nAsha,Rai,02/03/2015,F,6,,,,\nBina,Rai,06/07/2015,F,6,,,,`)
    expect(await screen.findByRole('button', { name: /Add 2/ })).toBeEnabled()
    expect(bodies().at(-1)?.students.map((s) => s.birthDate).slice(0, 4)).toEqual(['2014-03-19', '', '2015-05-05', ''])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, month first' }))
    expect(await screen.findByRole('button', { name: /Add 7/ })).toBeEnabled()
  })

  it('offers to add the next class where one course carries the grade, and makes it only on Add', async () => {
    setsUpClasses.value = true
    courses.list = [{ courseId: 'c4', gradeLevels: ['4'] }]
    apiPost.mockImplementation(async (url: string, body: { dryRun?: boolean; background?: boolean }) =>
      url.startsWith('/academics/sections') ? { courseId: 'c4', gradeLevel: '4', created: [], existing: [] } : body.background ? { jobId: 'job-1', status: 'queued', totalRows: 1, schoolId: 'school-1' } : result(!!body.dryRun, [{ row: 1, outcome: 'new', reasons: [] }]),
    )
    const classCalls = () => apiPost.mock.calls.filter(([url]) => url === '/academics/sections?mode=bulk-by-grade')
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,4C,,,,`)
    await userEvent.click(await screen.findByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    await userEvent.click(await screen.findByRole('button', { name: 'Add class 4 C' }))
    expect(screen.queryByRole('button', { name: 'Add without a class' })).not.toBeInTheDocument()
    expect(classCalls()).toHaveLength(0)
    await userEvent.click(await screen.findByRole('button', { name: /Add 1/ }))
    await waitFor(() => expect(bodies().at(-1)).toMatchObject({ background: true, students: [{ section: 'C' }] }))
    expect(classCalls()).toEqual([['/academics/sections?mode=bulk-by-grade', { schoolId: 'school-1', academicYearId: 'y83', gradeLevel: '4', courseId: 'c4', count: 3 }]])
  })

  it('still names the added class when it exists by the time Add is pressed again', async () => {
    setsUpClasses.value = true
    courses.list = [{ courseId: 'c4', gradeLevels: ['4'] }]
    let refused = false
    apiPost.mockImplementation(async (url: string, body: { dryRun?: boolean; background?: boolean }) => {
      if (url.startsWith('/academics/sections')) {
        madeClasses.list = [{ courseId: 'c4', gradeLevel: '4', sectionNumber: 'C' }]
        return { courseId: 'c4', gradeLevel: '4', created: [], existing: [] }
      }
      if (body.background && !refused) {
        refused = true
        throw envelope(503, { message: 'Busy' })
      }
      return body.background ? { jobId: 'job-1', status: 'queued', totalRows: 1, schoolId: 'school-1' } : result(!!body.dryRun, [{ row: 1, outcome: 'new', reasons: [] }])
    })
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,4C,,,,`)
    await userEvent.click(await screen.findByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    await userEvent.click(await screen.findByRole('button', { name: 'Add class 4 C' }))
    await userEvent.click(await screen.findByRole('button', { name: /Add 1/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await userEvent.click(await screen.findByRole('button', { name: /Add 1/ }))
    await waitFor(() => expect(bodies().filter((b) => b.background)).toHaveLength(2))
    expect(bodies().at(-1)).toMatchObject({ students: [{ section: 'C' }] })
    expect(apiPost.mock.calls.filter(([url]) => url === '/academics/sections?mode=bulk-by-grade')).toHaveLength(1)
  })

  it('keeps "add without a class" when more than one course carries the grade', async () => {
    setsUpClasses.value = true
    courses.list = [{ courseId: 'c4', gradeLevels: ['4'] }, { courseId: 'm4', gradeLevels: ['4'] }]
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,4C,,,,`)
    await userEvent.click(await screen.findByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    expect(await screen.findByRole('button', { name: 'Add without a class' })).toBeInTheDocument()
  })

  it('leaves a row out when told to', async () => {
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }, { row: 2, outcome: 'fix', reasons: [{ code: 'gender_unknown', field: 'gender', message: 'Unknown' }] }]))
    render(page())
    await drop(`${TEMPLATE}\nSujal,Shrestha,2014-12-19,M,6,,,,\nAnjali,Tamang,2017-02-01,?,4,,,,`)
    await userEvent.click(await screen.findByRole('button', { name: 'Leave 1 out' }))
    expect(screen.queryByRole('button', { name: /^Leave .* out$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add 1/ })).toBeEnabled()
  })

  it('admits into the year when ticked, and follows the job to the end', async () => {
    job = finished({ studentsEnrolled: 2 })
    render(page())
    await drop(FILE)
    await userEvent.click(await screen.findByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    await waitFor(() => expect(bodies().at(-1)).toEqual({ students: SENT, schoolId: 'school-1', enrollInAcademicYearId: 'y83', dryRun: true }))
    await userEvent.click(await screen.findByRole('button', { name: /Add 2/ }))
    expect(bodies().at(-1)).toMatchObject({ enrollInAcademicYearId: 'y83', background: true })
    expect(await screen.findByText(/2 admitted into 2083/)).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/students/import/jobs/job-1', { schoolId: 'school-1' })
  })

  it('undoes a finished import after saying what stays', async () => {
    job = finished()
    render(page())
    await drop(FILE)
    await userEvent.click(await screen.findByRole('button', { name: /Add 2/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Undo this import' }))
    expect(await screen.findByText(/1 student is kept/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove 1 student' }))
    expect(await screen.findByText('Removed 1 student')).toBeInTheDocument()
    expect(apiPost).toHaveBeenCalledWith('/academics/students/import/jobs/job-1/undo', { dryRun: false, fromRow: undefined, schoolId: 'school-1' })
  })

  it('says why the check failed, and tries again', async () => {
    apiPost.mockRejectedValueOnce(envelope(400, { code: 'IMPORT_ENROLL_NEEDS_BACKGROUND', message: 'x' }))
    render(page())
    await drop(FILE)
    expect(await screen.findByText(/The rows couldn't be checked/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Add \d/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: /Add 2/ })).toBeInTheDocument()
  })

  it('says in plain words that a check got no answer, never "may have been saved"', async () => {
    apiPost.mockRejectedValueOnce(asHostingFailure(new AxiosError('Network Error', 'ERR_NETWORK', { method: 'post', data: '{"dryRun":true}' } as never)))
    render(page())
    await drop(FILE)
    expect(await screen.findByText("The rows couldn't be checked: Couldn’t reach EdForge. Check your connection and try again.")).toBeInTheDocument()
  })

  it('matches another system from its saved columns and goes straight to the check', async () => {
    mappings = [{ source: 'other', columns: { fullName: 'Pupil', dateOfBirth: 'Born on', gender: 'Sex', gradeLevel: 'Std' }, updatedBy: 'u', updatedAt: '2026-11-20T00:00:00Z' }]
    apiPost.mockResolvedValue(result(true, [{ row: 1, outcome: 'new', reasons: [] }]))
    render(page())
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/import-mappings'))
    await drop('Pupil,Born on,Sex,Std\nRam Bahadur Thapa,2015-01-01,M,3', 'list.csv')
    expect(await screen.findByRole('button', { name: /Add 1/ })).toBeInTheDocument()
    expect(bodies()[0]).toMatchObject({ students: [{ firstName: 'Ram Bahadur', lastName: 'Thapa', birthDate: '2015-01-01', gender: 'male', gradeLevel: '3' }], dryRun: true })
  })

  it('asks to match columns for another system, waits for the needed ones, and saves the matches', async () => {
    render(page())
    await drop('Student,Born on,Sex,Class\nRam Bahadur Thapa,2015-01-01,M,3', 'list.csv')
    expect(await screen.findByText('Still needed: First name, Last name, Birthday')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Check/ })).toBeDisabled()
    for (const [column, field] of [['Student', 'Full name'], ['Born on', 'Birthday']]) {
      await userEvent.click(screen.getByRole('button', { name: new RegExp(`Change.*${column}`) }))
      await userEvent.click(await screen.findByRole('radio', { name: field }))
    }
    await userEvent.click(screen.getByRole('button', { name: /Check/ }))
    expect(apiPut).toHaveBeenCalledWith('/academics/schools/school-1/import-mappings/other', { columns: { fullName: 'Student', dateOfBirth: 'Born on', gender: 'Sex', gradeLevel: 'Class' } })
    await waitFor(() => expect(bodies()).toHaveLength(1))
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
  })

  it('says on the outcome why a retry sent nothing', async () => {
    job = finished({ status: 'succeeded', studentsCreated: 1, failed: 1, rowOutcomes: [{ row: 1, outcome: 'new', studentId: 'n1', reasons: [] }, { row: 2, outcome: 'fix', reasons: [] }] })
    render(page())
    await drop(FILE)
    await userEvent.click(await screen.findByRole('button', { name: /Add 2/ }))
    const retry = await screen.findByRole('button', { name: /Try th/ })
    jobs = [finished({ status: 'running', createdAt: new Date().toISOString() })]
    const sent = bodies().length
    await userEvent.click(retry)
    expect(await screen.findByText(/still running/)).toBeInTheDocument()
    expect(bodies()).toHaveLength(sent)
  })

  it('uses the register dry run and import job for its archetype', async () => {
    archetype = 'PABSON'
    parseRegister.mockResolvedValue({ fileName: 'register.xlsx', rowCount: 2, rows: [{ FullName: 'Sujal Shrestha', 'Student Id': '1', DOB: '2071-09-04', CurrentClass: '6' }, { FullName: 'Ritesh Yadav', 'Student Id': '2', DOB: '2090-03-31', CurrentClass: '2' }], mappedColumns: ['FullName'], extraColumns: [], missingRequired: [], detectedColumns: [], missingColumns: [] })
    preview.mockResolvedValue({ succeeded: 1, failed: 1, skipped: 0, findings: [{ row: 2, field: 'DOB', level: 'error', message: 'DOB is in the future' }], duplicates: [] })
    start.mockResolvedValue({ jobId: 'job-1' })
    const view = render(page())
    await userEvent.upload(screen.getByTestId('import-register'), csv('register.xlsx', 'x'))
    expect(await screen.findByText(/DOB is in the future/)).toBeInTheDocument()
    expect(screen.getByText(/Repeats and near matches aren't checked for a register file/)).toBeInTheDocument()
    expect(preview).toHaveBeenCalledWith({ students: expect.any(Array), schoolId: 'school-1' })
    await userEvent.click(screen.getByLabelText(/^Admit th(is|ese) [0-9]+ students? to 2083/))
    await userEvent.click(screen.getByRole('button', { name: /Add 1/ }))
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school-1', enrollInAcademicYearId: 'y83' }))
    registerJob = { status: 'succeeded', totalRows: 2, studentsCreated: 1, studentsEnrolled: 1, failed: 1, skipped: 0 }
    view.rerender(page())
    await waitFor(() => expect(screen.getByText("1 added. 1 couldn't be saved")).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Undo this import' })).not.toBeInTheDocument()
  })

  it("refuses someone who cannot add students in the review's words, under the page title, and reads nothing (FS-11)", async () => {
    await initI18n().changeLanguage('en')
    canCreate.value = false
    apiGet.mockClear()
    try {
      render(<ImportStudentsPage />)
      expect(screen.getByRole('heading', { level: 1, name: 'Import students' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 2, name: 'Only the principal or school admin imports students' })).toBeInTheDocument()
      expect(screen.getByText('Your principal or school admin can import a list, or give you access.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /template/i })).not.toBeInTheDocument()
      expect(apiGet).not.toHaveBeenCalled()
    } finally {
      canCreate.value = true
    }
  })
})
