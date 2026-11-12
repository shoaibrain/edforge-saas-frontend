/**
 * Generate invoices — Batch. Whole grades go to the server as grade codes,
 * picked students by id; a batch is always drafts, and the result screen
 * issues them when the server reports their ids.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

type Student = { studentId: string; firstName: string; lastName: string; fullName: string; currentGradeLevel: string; status: string }

const student = (id: string, name: string, grade: string): Student => ({
  studentId: id,
  firstName: name,
  lastName: '',
  fullName: name,
  currentGradeLevel: grade,
  status: 'active',
})

const h = vi.hoisted(() => ({
  roster: [] as Student[],
  generate: vi.fn(),
  issue: vi.fn(),
  job: undefined as unknown,
  navigate: vi.fn(),
}))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useEnrolledStudents: () => ({ data: h.roster, isLoading: false, isError: false, refetch: vi.fn() }),
    useFeeStructures: () => ({
      isLoading: false,
      data: [
        {
          id: 'Exam',
          name: 'Exam',
          amount: 2000,
          taxRate: 0,
          gradeLevels: [],
          isActive: true,
          feeType: 'exam',
          frequency: 'quarterly',
          academicYearId: 'ay-26',
          academicYear: '2026-2027',
        },
      ],
    }),
    useAcademicYears: () => ({
      isLoading: false,
      data: [{ yearId: 'ay-26', name: '2026-2027', status: 'active', isCurrent: true, startDate: '2026-04-14' }],
    }),
    useBulkGenerateInvoices: () => ({ mutate: h.generate, isPending: false }),
    useBulkPreviewByGrade: () => ({ data: undefined, isFetching: false, isError: false }),
    useAsyncBulkJob: () => ({ data: h.job }),
    useIssueInvoicesInChunks: () => ({ mutate: h.issue, isPending: false }),
  }
})

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
    numberFormat: 'south_asian',
    locale: 'ne-NP',
    weekStartsOn: 'sunday',
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  Link: ({ children, to, search }: any) => (
    <a href={`${to}${search?.status ? `?status=${search.status}` : ''}`}>{children}</a>
  ),
}))

// Keys come back as-is; `name` and `grade` options are appended so labels differ.
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => {
      const tag = o && (typeof o.name === 'string' ? o.name : typeof o.grade === 'string' ? o.grade : undefined)
      return tag ? `${k}|${tag}` : k
    },
    i18n: { language: 'en' },
  }),
  normalizePlatformLanguage: (l: string) => l,
}))

import { Batch } from '../Batch'

function renderBatch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Batch schoolId="school-1" />
    </QueryClientProvider>,
  )
}

const gradeButton = (grade: string) => screen.getByText(`generateInvoices.gradeLabel|${grade}`).closest('button')!
const tickExam = () => fireEvent.click(screen.getByRole('checkbox', { name: 'generateInvoices.charges.includeFee|Exam' }))
const pickFirstTerm = () => fireEvent.click(screen.getByRole('radio', { name: 'generateInvoices.settings.termFirst' }))
const generateButton = () => screen.getByText('generateInvoices.batch.generate')
const lastCall = () => h.generate.mock.calls.at(-1) as [{ data: Record<string, unknown>; options: { idempotencyKey: string } }, { onSuccess: (r: unknown) => void }]

afterEach(() => {
  cleanup()
  h.generate.mockReset()
  h.issue.mockReset()
  h.navigate.mockReset()
  h.job = undefined
})

describe('Batch — who gets an invoice', () => {
  it('sends whole grades as grade codes, not the roster', () => {
    h.roster = [student('a', 'Asha', '1'), student('b', 'Bikram', '1'), student('c', 'Chandra', '2')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())

    expect(h.generate).toHaveBeenCalledTimes(1)
    const [{ data, options }] = lastCall()
    expect(data).toMatchObject({
      selectionMode: 'grades',
      gradeLevels: ['1'],
      feeStructureIds: ['Exam'],
      billingPeriod: 'First Term',
      academicYear: '2026-2027',
    })
    expect(data).not.toHaveProperty('studentIds')
    expect(options.idempotencyKey).toEqual(expect.any(String))
  })

  it('sends picked students by id', () => {
    h.roster = [student('a', 'Asha', '1'), student('b', 'Bikram', '1')]
    renderBatch()
    fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.batch.pickStudents' }))
    fireEvent.change(screen.getByPlaceholderText('generateInvoices.batch.searchPlaceholder'), { target: { value: 'Bik' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'generateInvoices.batch.selectStudent|Bikram' }))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())

    const [{ data }] = lastCall()
    expect(data).toMatchObject({ selectionMode: 'students', studentIds: ['b'] })
    expect(data).not.toHaveProperty('gradeLevels')
  })

  it('starts the pick list from the grades already chosen, so one untick leaves a student out', () => {
    h.roster = [student('a', 'Asha', '1'), student('b', 'Bikram', '1')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.batch.pickStudents' }))
    fireEvent.change(screen.getByPlaceholderText('generateInvoices.batch.searchPlaceholder'), { target: { value: 'Asha' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'generateInvoices.batch.selectStudent|Asha' }))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())

    expect(lastCall()[0].data).toMatchObject({ selectionMode: 'students', studentIds: ['b'] })
  })

  it('asks before generating for more than 100 students', () => {
    h.roster = Array.from({ length: 101 }, (_, i) => student(`s${i}`, `Student ${i}`, '3'))
    renderBatch()
    fireEvent.click(gradeButton('3'))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())

    expect(h.generate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('generateInvoices.batch.confirmAction'))
    expect(h.generate).toHaveBeenCalledTimes(1)
  })

  it('reuses the Idempotency-Key when the same batch is submitted twice', () => {
    h.roster = [student('a', 'Asha', '1')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())
    fireEvent.click(generateButton())

    const keys = h.generate.mock.calls.map(([arg]) => (arg as { options: { idempotencyKey: string } }).options.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
  })
})

describe('Batch — after generating', () => {
  const generateOneGrade = () => {
    h.roster = [student('a', 'Asha', '1'), student('b', 'Bikram', '1')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    tickExam()
    pickFirstTerm()
    fireEvent.click(generateButton())
  }

  it('offers Issue all for the drafts the server reported', async () => {
    generateOneGrade()
    act(() => lastCall()[1].onSuccess({
      mode: 'sync',
      generated: 2,
      skipped: 1,
      errors: [],
      invoiceIds: ['i1', 'i2'],
      skippedStudents: [{ studentId: 'b', reason: 'duplicate', invoiceId: 'old-1' }],
    }))

    await screen.findByText('generateInvoices.result.title')
    expect(screen.getByText('generateInvoices.result.reasonDuplicate')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.result.viewInvoice').closest('a')).toHaveAttribute('href', '/invoices/$invoiceId')

    fireEvent.click(screen.getByText('generateInvoices.result.issueAll'))
    expect(h.issue).toHaveBeenCalledTimes(1)
    expect((h.issue.mock.calls[0][0] as { invoiceIds: string[] }).invoiceIds).toEqual(['i1', 'i2'])
  })

  it('shows a background run, then its drafts, to review from Invoices when no ids came back', async () => {
    generateOneGrade()
    act(() => lastCall()[1].onSuccess({ mode: 'async', jobId: 'job-1' }))

    await screen.findByText('generateInvoices.batch.runningTitle')
    fireEvent.click(screen.getByText('generateInvoices.batch.runInBackground'))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices', search: { status: 'draft' } })
  })

  it('turns a finished background run into the result, without Issue all when it reported no ids', async () => {
    generateOneGrade()
    h.job = {
      jobId: 'job-1',
      status: 'succeeded',
      totalRecords: 2,
      succeeded: 2,
      failed: 0,
      skipped: 0,
      createdAt: '',
      updatedAt: '',
    }
    act(() => lastCall()[1].onSuccess({ mode: 'async', jobId: 'job-1' }))

    await screen.findByText('generateInvoices.result.title')
    expect(screen.queryByText('generateInvoices.result.issueAll')).toBeNull()
    expect(screen.getByText('generateInvoices.result.issueUnavailable')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.result.reviewDrafts').closest('a')).toHaveAttribute('href', '/invoices?status=draft')
  })
})
