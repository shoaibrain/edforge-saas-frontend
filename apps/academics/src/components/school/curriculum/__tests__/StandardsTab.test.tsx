/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ContentStandard, CourseStandardsMigrationResult, LearningStandard, LearningStandardImportResult, StandardsCoverageResponse } from '../../../../types/wave1'
import { StandardsTab } from '../StandardsTab'

const perms = { create: true, edit: true }
let standardsOn = false
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => perms,
  useAcadFlag: (flag: string) => flag === 'acadStandards' && standardsOn,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

const apiGet = vi.fn()
const apiPost = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const envelope = (status: number, code: string, message: string, meta: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: status === 409 ? 'CONFLICT' : 'BAD_REQUEST', code, message, meta } } })

const NCF: ContentStandard = {
  contentStandardId: 'ncf',
  schoolId: 'school-1',
  title: 'National Curriculum Framework',
  version: '2076',
  lastImport: { importVersion: 1, importedAt: '2026-05-01T06:00:00Z', importedBy: 'u', rows: 5, created: 5, updated: 0, unchanged: 0 },
  createdAt: '2026-05-01T00:00:00Z',
  updatedAt: '2026-05-01T00:00:00Z',
  updatedBy: 'u',
}

function std(id: string, code: string, description: string, extra: Partial<LearningStandard> = {}): LearningStandard {
  return { learningStandardId: id, contentStandardId: 'ncf', schoolId: 'school-1', learningStandardItemCode: code, description, gradeLevels: [], createdAt: '', updatedAt: '', updatedBy: 'u', ...extra }
}

const CATALOGUE = [
  std('c1', 'SCI.C1', 'Scientific inquiry', { academicSubjectDescriptor: 'Science', learningStandardCategory: 'competency' }),
  std('m1', 'MAT.6.1', 'Adds fractions', { academicSubjectDescriptor: 'Mathematics', gradeLevels: ['6'], learningStandardCategory: 'outcome' }),
  std('o1', 'SCI.6.1', 'Names the parts of a plant', { academicSubjectDescriptor: 'Science', parentLearningStandardId: 'c1', gradeLevels: ['6'] }),
  std('o2', 'SCI.7.1', 'Explains photosynthesis', { academicSubjectDescriptor: 'Science', parentLearningStandardId: 'c1', gradeLevels: ['7'] }),
  std('x1', 'GEN.1', 'Works with others'),
]

const COURSES = [
  { courseId: 'sci', courseCode: 'SCI6', courseName: 'Science 6–7', gradeLevels: ['6', '7'], isActive: true, learningStandardIds: ['c1'] },
  { courseId: 'mat', courseCode: 'MAT6', courseName: 'Mathematics 6', gradeLevels: ['6'], isActive: true, standards: [{ standardId: 'old', standardCode: 'MAT.6.1', standardName: 'Adds fractions', framework: 'NCF' }] },
  { courseId: 'art', courseCode: 'ART6', courseName: 'Art 6', gradeLevels: ['6'], isActive: true },
]

const row = { courseId: 'sci', courseCode: 'SCI6', courseName: 'Science 6–7', evidence: { classworkItems: 2, examPapers: 1 } }
const COVERAGE: StandardsCoverageResponse = {
  schoolId: 'school-1',
  academicYearId: 'y83',
  courses: [
    { ...row, gradeLevel: '6', aligned: 1, assessed: 1, alignedOutcomeIds: ['o1'], assessedOutcomeIds: ['o1'] },
    { ...row, gradeLevel: '7', aligned: 1, assessed: 0, alignedOutcomeIds: ['o2'], assessedOutcomeIds: [] },
  ],
}

const PLAN: LearningStandardImportResult = {
  contentStandardId: 'ncf',
  dryRun: true,
  importVersion: 2,
  rows: 4,
  created: 3,
  updated: 1,
  unchanged: 0,
  notInFile: 1,
  items: [],
  errors: [],
}

const MOVE: CourseStandardsMigrationResult = {
  dryRun: true,
  coursesWithCopiedStandards: 1,
  migrated: 0,
  matched: 1,
  notFound: 0,
  ambiguous: 0,
  courses: [{ courseId: 'mat', courseCode: 'MAT6', matched: [{ standardCode: 'MAT.6.1', learningStandardId: 'm1' }], unmatched: [] }],
}

const CSV = 'code,description,parentCode\nSCI.6.2,Grows a seed,SCI.C1\n'

let frameworks: ContentStandard[]
let coverage: () => Promise<unknown>
let catalogueFails: boolean

beforeEach(() => {
  vi.clearAllMocks()
  perms.create = true
  perms.edit = true
  standardsOn = false
  frameworks = [NCF]
  coverage = () => Promise.resolve(COVERAGE)
  catalogueFails = false
  apiGet.mockImplementation((url: string) => {
    if (url === '/academics/content-standards') return Promise.resolve({ items: frameworks })
    if (url === '/academics/learning-standards') return catalogueFails ? Promise.reject(new Error('Network Error')) : Promise.resolve({ items: CATALOGUE })
    if (url === '/academics/learning-standards/coverage') return coverage()
    if (url === '/academics/courses') return Promise.resolve({ items: COURSES, hasMore: false, total: COURSES.length })
    if (url === '/schools/school-1/academic-years') return Promise.resolve([{ yearId: 'y83', name: '2083', isCurrent: true }])
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
  apiPost.mockImplementation((url: string, body: { dryRun?: boolean }) => {
    if (url === '/academics/content-standards/ncf/import?schoolId=school-1') return Promise.resolve({ ...PLAN, dryRun: body.dryRun === true })
    if (url === '/academics/courses/standards/migrate?schoolId=school-1') return Promise.resolve(MOVE)
    return Promise.reject(new Error(`unexpected POST ${url}`))
  })
})

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StandardsTab />
    </QueryClientProvider>,
  )
}

async function previewFile(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: standardsOn ? 'Import standards' : 'Preview import' }))
  const dialog = await screen.findByRole('dialog')
  await user.upload(within(dialog).getByTestId('standards-file'), new File([CSV], 'ncf-science.csv', { type: 'text/csv' }))
  await within(dialog).findByText('ncf-science.csv')
  await user.click(within(dialog).getByRole('button', { name: 'Preview import' }))
  return dialog
}

describe('StandardsTab, browser', () => {
  it('heads the tab with the outcomes, how many a course plans to cover and how many were assessed, from the server', async () => {
    renderTab()
    const hero = await screen.findByRole('region', { name: 'Standards at a glance' })
    expect(within(hero).getByText('National Curriculum Framework (2076)')).toBeInTheDocument()
    expect(within(hero).getByText('4')).toBeInTheDocument()
    expect(within(hero).getByText('in 2 subjects')).toBeInTheDocument()
    expect(within(hero).getByText('Under 1 competency')).toBeInTheDocument()
    expect(await within(hero).findByText('2 of 4')).toBeInTheDocument()
    expect(within(hero).getByRole('img', { name: '2 aligned, 2 not aligned' })).toBeInTheDocument()
    expect(within(hero).getByText('1 of 2')).toBeInTheDocument()
    expect(within(hero).getByText('aligned outcomes checked in 2083')).toBeInTheDocument()
    expect(within(hero).getByText('1 course lists standards')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/learning-standards', { schoolId: 'school-1' })
    expect(apiGet).toHaveBeenCalledWith('/academics/learning-standards/coverage', { schoolId: 'school-1', academicYearId: 'y83' })
  })

  it('lists the standards by subject, each competency with its outcomes, and says which are aligned and assessed', async () => {
    renderTab()
    const science = await screen.findByRole('list', { name: 'Science standards' })
    await within(science).findByText('Assessed')
    const items = within(science).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('SCI.C1')
    expect(items[0]).toHaveTextContent('Competency')
    expect(items[0]).toHaveTextContent('2 of 2 outcomes aligned')
    expect(items[1]).toHaveTextContent(/SCI\.6\.1Names the parts of a plantGrade 6Assessed/)
    expect(items[2]).toHaveTextContent(/SCI\.7\.1Explains photosynthesisGrade 7Aligned/)
    expect(within(screen.getByRole('list', { name: 'Mathematics standards' })).getByRole('listitem')).toHaveTextContent('Not aligned')
    expect(screen.getByRole('list', { name: 'No subject standards' })).toHaveTextContent('GEN.1')
    expect(screen.getByText('5 standards')).toBeInTheDocument()
  })

  it('search keeps the competency of a found outcome, and Show all clears it', async () => {
    const user = userEvent.setup()
    renderTab()
    await user.type(await screen.findByRole('searchbox', { name: 'Search standards' }), 'photosynth')
    expect(screen.getByText('Showing 1 of 5 standards')).toBeInTheDocument()
    const science = screen.getByRole('list', { name: 'Science standards' })
    expect(science).toHaveTextContent('SCI.C1')
    expect(science).toHaveTextContent('SCI.7.1')
    expect(science).not.toHaveTextContent('SCI.6.1')
    expect(screen.queryByRole('list', { name: 'Mathematics standards' })).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: 'Search standards' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search standards' }), 'nothing like it')
    expect(screen.getByText('No standard matches. Try another word or clear the filters.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByText('5 standards')).toBeInTheDocument()
  })

  it('by course: each course with the standards it lists and its coverage per grade', async () => {
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: 'By course' }))
    const list = screen.getByRole('list', { name: 'Courses and their standards' })
    const science = within(list).getByRole('listitem', { name: 'Science 6–7' })
    expect(science).toHaveTextContent('SCI6')
    expect(science).toHaveTextContent('1 standard')
    expect(within(science).getByRole('list', { name: 'Standards of Science 6–7' })).toHaveTextContent('SCI.C1Scientific inquiry')
    expect(await within(science).findByText('Outcomes: 1 planned, 1 assessed')).toBeInTheDocument()
    expect(within(science).getByRole('img', { name: '0 of 1 outcomes assessed' })).toBeInTheDocument()
    expect(screen.getByText('2 active courses list no standards yet.')).toBeInTheDocument()
  })

  it('says coverage is for school staff when the server refuses it', async () => {
    coverage = () => Promise.reject(envelope(403, 'ACADEMIC_AGGREGATES_STAFF_ONLY', 'School-wide figures are visible to school staff'))
    renderTab()
    expect(await screen.findAllByText('Coverage is shown to school staff.')).toHaveLength(2)
    expect(screen.getByRole('list', { name: 'Science standards' })).not.toHaveTextContent('Aligned')
  })

  it('says so when the standards could not load, and tries again', async () => {
    catalogueFails = true
    const user = userEvent.setup()
    renderTab()
    expect(await screen.findByText("Couldn't load the standards.")).toBeInTheDocument()
    catalogueFails = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Science standards' })).toBeInTheDocument()
  })

  it('without a framework, says adding one is not turned on and offers no write', async () => {
    frameworks = []
    renderTab()
    expect(await screen.findByText('No framework yet')).toBeInTheDocument()
    expect(screen.getByText('Standards come in from your curriculum framework. Adding one is not turned on for this school yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add framework' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Preview import' })).not.toBeInTheDocument()
  })
})

describe('StandardsTab, import and move while acadStandards is off', () => {
  it('offers Preview import only, and shows the dry run without an Import button', async () => {
    const user = userEvent.setup()
    renderTab()
    expect(await screen.findByRole('button', { name: 'Preview import' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Import standards' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add framework' })).not.toBeInTheDocument()

    const dialog = await previewFile(user)
    expect(apiPost).toHaveBeenCalledWith('/academics/content-standards/ncf/import?schoolId=school-1', { format: 'csv', csv: CSV, dryRun: true })
    const plan = await within(dialog).findByRole('list', { name: 'What the import does' })
    expect(within(plan).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '3 new standards',
      '1 standard changes',
      '1 standard of the framework is not in the file and is kept',
    ])
    expect(within(dialog).getByText('Importing is not turned on for this school yet. This preview shows what it would do; nothing has changed.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Import standards' })).not.toBeInTheDocument()
    expect(apiPost).toHaveBeenCalledTimes(1)
  })

  it("lists the rows a file can't import", async () => {
    apiPost.mockResolvedValue({
      ...PLAN,
      created: 0,
      updated: 0,
      notInFile: 0,
      errors: [
        { row: 2, code: 'duplicate_code', field: 'learningStandardItemCode', message: 'Code SCI.6.2 is also on row 1' },
        { row: 3, code: 'invalid_row', field: 'description', message: 'Required' },
      ],
    })
    const user = userEvent.setup()
    renderTab()
    const dialog = await previewFile(user)
    const plan = await within(dialog).findByRole('list', { name: 'What the import does' })
    expect(within(plan).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Row 2: this code is on another row too.',
      'Row 3: description is missing or not allowed.',
    ])
    expect(within(dialog).getByText('Nothing is imported while a row is wrong. Fix the file and choose it again.')).toBeInTheDocument()
  })

  it('previews moving copied course standards to the catalogue, with no Move button', async () => {
    const user = userEvent.setup()
    renderTab()
    expect(await screen.findByText('1 course lists standards as copied text')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Preview the move' }))
    const dialog = await screen.findByRole('dialog')
    expect(apiPost).toHaveBeenCalledWith('/academics/courses/standards/migrate?schoolId=school-1', { detail: true })
    const plan = await within(dialog).findByRole('list', { name: 'What moves' })
    expect(within(plan).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1 standard matches the catalogue and moves', 'MAT6: 1 move, 0 stay'])
    expect(within(dialog).getByText('Moving is not turned on for this school yet. This preview shows what would move; nothing has changed.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Move standards' })).not.toBeInTheDocument()
  })

  it('hides the move without permission to edit courses', async () => {
    perms.edit = false
    renderTab()
    await screen.findByRole('list', { name: 'Science standards' })
    expect(screen.queryByRole('button', { name: 'Preview the move' })).not.toBeInTheDocument()
  })
})

describe('StandardsTab, writes while acadStandards is on', () => {
  beforeEach(() => {
    standardsOn = true
  })

  it('imports after the preview, and words a STANDARDS_DISABLED refusal', async () => {
    const user = userEvent.setup()
    renderTab()
    expect(await screen.findByRole('button', { name: 'Add framework' })).toBeInTheDocument()
    const dialog = await previewFile(user)
    await within(dialog).findByRole('list', { name: 'What the import does' })
    expect(within(dialog).queryByText(/Importing is not turned on/)).not.toBeInTheDocument()

    apiPost.mockRejectedValueOnce(envelope(409, 'STANDARDS_DISABLED', 'Curriculum standards are not turned on for this tenant', { flag: 'acadStandards' }))
    await user.click(within(dialog).getByRole('button', { name: 'Import standards' }))
    expect(apiPost).toHaveBeenLastCalledWith('/academics/content-standards/ncf/import?schoolId=school-1', { format: 'csv', csv: CSV })
    expect(await within(dialog).findByText('Standards are not turned on for this school yet, so nothing was saved.')).toBeInTheDocument()
  })

  it('adds a framework, and words CONTENT_STANDARD_EXISTS', async () => {
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByRole('button', { name: 'Add framework' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Add framework' }))
    expect(within(dialog).getAllByText('Enter this to add the framework.')).toHaveLength(2)
    expect(apiPost).not.toHaveBeenCalled()

    apiPost.mockRejectedValueOnce(envelope(409, 'CONTENT_STANDARD_EXISTS', 'This framework version is already held by the school', { contentStandardId: 'ncf' }))
    await user.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'National Curriculum Framework')
    await user.type(within(dialog).getByRole('textbox', { name: /Version/ }), '2076')
    await user.click(within(dialog).getByRole('button', { name: 'Add framework' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith('/academics/content-standards?schoolId=school-1', { title: 'National Curriculum Framework', version: '2076' }),
    )
    expect(await within(dialog).findByText('This framework version is already added.')).toBeInTheDocument()
  })
})
