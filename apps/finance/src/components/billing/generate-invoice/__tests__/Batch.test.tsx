/**
 * Generate invoices — Batch. Whole grades go to the server as grade codes,
 * picked students by id; each grade's check carries only its own fees; a
 * batch is always drafts, and the result screen issues them.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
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

const fee = (id: string, gradeLevels: string[], over: Record<string, unknown> = {}) => ({
  id,
  name: id,
  amount: 2000,
  taxRate: 0,
  gradeLevels,
  isActive: true,
  feeType: 'exam',
  frequency: 'quarterly',
  academicYearId: 'ay-26',
  academicYear: '2026-2027',
  createdAt: '2026-04-01T00:00:00Z',
  ...over,
})

// One array each, as React Query hands back the same data between renders.
const FEES = [fee('Exam', []), fee('Grade 1 Fee', ['1'], { feeType: 'tuition', frequency: 'annual', amount: 3000 })]
const YEARS = [{ yearId: 'ay-26', name: '2026-2027', status: 'active', isCurrent: true, startDate: '2026-04-14' }]

const h = vi.hoisted(() => ({
  roster: [] as Student[],
  /** The server's per-grade counts; `null` is a backend that can't count. */
  counts: null as Array<{ gradeLevel: string; count: number }> | null,
  rosterEnabled: [] as boolean[],
  /** The server's preview per grade; unset grades get no answer. */
  previews: null as Record<string, unknown> | null,
  generate: vi.fn(),
  issue: vi.fn(),
  job: undefined as unknown,
  navigate: vi.fn(),
  previewCalls: [] as unknown[][],
  /** The preview request is still in flight. */
  fetching: false,
  freshFees: false,
}))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useGradeCounts: () => ({ data: h.counts, isLoading: false, isError: false }),
    useEnrolledStudents: (_school: string, options?: { enabled?: boolean }) => {
      const enabled = options?.enabled ?? true
      h.rosterEnabled.push(enabled)
      return { data: enabled ? h.roster : undefined, isLoading: false, isError: false, refetch: vi.fn() }
    },
    useFeeStructures: () => ({ isLoading: false, data: h.freshFees ? FEES.map((f) => ({ ...f })) : FEES }),
    useAcademicYears: () => ({ isLoading: false, data: YEARS }),
    useBulkGenerateInvoices: () => ({ mutate: h.generate, isPending: false }),
    useBulkPreviewByGrade: (...args: unknown[]) => {
      h.previewCalls.push(args)
      const requests = args[1] as Array<{ grade: string }>
      const data = h.previews
        ? requests.filter((r) => h.previews![r.grade]).map((r) => ({ grade: r.grade, preview: h.previews![r.grade] }))
        : undefined
      return { data, isFetching: h.fetching, isError: false }
    },
    useAsyncBulkJob: () => ({ data: h.job }),
    useIssueInvoicesInChunks: () => ({ mutate: h.issue, isPending: false }),
  }
})

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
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
  Link: ({ children, to, search }: { children: React.ReactNode; to: string; search?: { status?: string } }) => (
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
const feeBox = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) })
const pickFee = (name: string) => fireEvent.click(feeBox(name))
const line = (feeStructureId: string, total: number) => ({ feeStructureId, kind: 'fee', name: feeStructureId, amount: total, discount: 0, taxAmount: 0, total })
const billable = (studentId: string, total: number, over: Record<string, unknown> = {}) => ({
  studentId,
  billingSource: 'standard',
  status: 'billable',
  lines: [line('Exam', total)],
  total,
  ...over,
})
const choosePeriod = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.settings.billingPeriod' }))
  fireEvent.click(await screen.findByRole('option', { name: 'generateInvoices.settings.termFirst' }))
}
const checked = () => waitFor(() => expect(screen.getByText('generateInvoices.batch.upToDate')).toBeInTheDocument())
const generateButton = () => screen.getByRole('button', { name: /^generateInvoices\.batch\.(generatePeriod|generateShort)/ })
const lastCall = () =>
  h.generate.mock.calls.at(-1) as [
    { data: Record<string, unknown>; options: { idempotencyKey: string } },
    { onSuccess: (r: unknown) => void; onError: (e: unknown) => void },
  ]

async function readyOneGrade(students: Student[] = [student('a', 'Asha', '1'), student('b', 'Bikram', '1')]) {
  h.roster = students
  renderBatch()
  fireEvent.click(gradeButton(students[0].currentGradeLevel))
  pickFee('Exam')
  await choosePeriod()
  await checked()
}

afterEach(() => {
  cleanup()
  h.generate.mockReset()
  h.issue.mockReset()
  h.navigate.mockReset()
  h.job = undefined
  h.previewCalls = []
  h.freshFees = false
  h.counts = null
  h.rosterEnabled = []
  h.previews = null
  h.fetching = false
})

describe('Batch — who and what', () => {
  it('lists the fees but takes no tick until students are chosen', () => {
    h.roster = [student('a', 'Asha', '1')]
    renderBatch()
    expect(feeBox('Exam')).toBeDisabled()
    expect(screen.getByText('generateInvoices.picker.pickWhoFirst')).toBeInTheDocument()
  })

  it('counts whole grades on the server, without loading the roster', async () => {
    h.counts = [{ gradeLevel: '1', count: 120 }, { gradeLevel: '2', count: 0 }]
    h.roster = [student('a', 'Asha', '1')]
    renderBatch()

    expect(gradeButton('1')).toBeInTheDocument()
    expect(screen.queryByText('generateInvoices.gradeLabel|2')).toBeNull()
    fireEvent.click(gradeButton('1'))
    pickFee('Exam')
    await choosePeriod()
    await checked()
    expect(h.rosterEnabled.every((enabled) => !enabled)).toBe(true)

    // 120 counted students still ask first, and go to the server as a grade code.
    fireEvent.click(generateButton())
    fireEvent.click(screen.getByText('generateInvoices.batch.confirmAction'))
    expect(lastCall()[0].data).toMatchObject({ selectionMode: 'grades', gradeLevels: ['1'] })
  })

  it('names the students the server bills that the page did not list', async () => {
    h.previews = {
      '1': {
        studentCount: 3,
        eligibleCount: 3,
        duplicateCount: 0,
        estimatedDurationSec: 1,
        students: [billable('a', 2000), billable('b', 2000), billable('z', 2000, { studentName: 'Zara New' })],
      },
    }
    await readyOneGrade()

    expect(screen.getByText('Zara New')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.batch.rowOffRoster')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.batch.showAll')).toBeInTheDocument()
  })

  it('totals what the server will bill, VAT included, not the page\'s catalog price', async () => {
    const taxedLine = { feeStructureId: 'Exam', kind: 'fee', name: 'Exam', amount: 1000, discount: 0, taxAmount: 130, total: 1130 }
    h.previews = {
      '1': {
        studentCount: 2,
        eligibleCount: 2,
        duplicateCount: 0,
        estimatedDurationSec: 1,
        students: [billable('a', 1130, { lines: [taxedLine] }), billable('b', 1130, { lines: [taxedLine] })],
        totals: { invoices: 2, students: 2, total: 2260 },
      },
    }
    await readyOneGrade()

    const total = screen.getByText('generateInvoices.batch.total').nextElementSibling!.textContent!.replace(/[^\d.]/g, '')
    // The catalog says 2 × 2,000 with no VAT; the server bills 2 × 1,130.
    expect(total.startsWith('2260')).toBe(true)
    expect(screen.queryByText('generateInvoices.batch.estimateNote')).not.toBeInTheDocument()
  })

  it('dims the total and says it is being checked while the server prices it', async () => {
    await readyOneGrade()
    expect(screen.queryByText('generateInvoices.batch.totalChecking')).toBeNull()
    h.fetching = true
    pickFee('Exam')
    pickFee('Exam')
    expect(await screen.findByText('generateInvoices.batch.totalChecking')).toBeInTheDocument()
    const total = screen.getByText('generateInvoices.batch.total').nextElementSibling as HTMLElement
    expect(total.className).toContain('opacity-50')
    expect(total.getAttribute('aria-busy')).toBe('true')
  })

  it('estimates only the grade the server could not check student by student', async () => {
    h.roster = [student('a', 'Asha', '1'), student('c', 'Chandra', '2')]
    h.previews = {
      '1': { studentCount: 1, eligibleCount: 1, duplicateCount: 0, estimatedDurationSec: 1, students: [billable('a', 2000)] },
      '2': { studentCount: 1, eligibleCount: 1, duplicateCount: 0, estimatedDurationSec: 1 },
    }
    renderBatch()
    fireEvent.click(gradeButton('1'))
    fireEvent.click(gradeButton('2'))
    pickFee('Exam')
    await choosePeriod()
    await checked()

    expect(screen.getByText('generateInvoices.batch.estimateSomeNote')).toBeInTheDocument()
  })

  it('refuses to generate a quarterly fee with no billing period, and says why', () => {
    h.roster = [student('a', 'Asha', '1')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    pickFee('Exam')
    expect(screen.getByTestId('period-per-period-hint')).toBeInTheDocument()
    fireEvent.click(generateButton())

    expect(h.generate).not.toHaveBeenCalled()
    expect(screen.getAllByText('generateInvoices.settings.billingPeriodRequired').length).toBeGreaterThan(0)
  })

  it('shows no per-period hint for an annual fee alone', () => {
    h.roster = [student('a', 'Asha', '1')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    pickFee('Grade 1 Fee')
    expect(screen.queryByTestId('period-per-period-hint')).not.toBeInTheDocument()
  })

  it('sends whole grades as grade codes, not the roster', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())

    expect(h.generate).toHaveBeenCalledTimes(1)
    const [{ data, options }] = lastCall()
    expect(data).toMatchObject({ selectionMode: 'grades', gradeLevels: ['1'], feeStructureIds: ['Exam'], billingPeriod: 'First Term' })
    expect(data).not.toHaveProperty('studentIds')
    expect(data).not.toHaveProperty('skipZeroTotal')
    expect(options.idempotencyKey).toEqual(expect.any(String))
  })

  it('checks each grade with only the fees that grade gets, and asks for per-student lines', async () => {
    h.roster = [student('a', 'Asha', '1'), student('c', 'Chandra', '2')]
    renderBatch()
    fireEvent.click(gradeButton('1'))
    fireEvent.click(gradeButton('2'))
    pickFee('Exam')
    pickFee('Grade 1 Fee')
    await choosePeriod()
    await checked()

    const [, requests, params] = h.previewCalls.at(-1) as [
      string,
      Array<{ grade: string; feeStructureIds: string[] }>,
      { detail?: string; academicYear?: string },
    ]
    expect(params).toMatchObject({ detail: 'lines', academicYear: '2026-2027' })
    expect(requests.find((r) => r.grade === '1')?.feeStructureIds.sort()).toEqual(['Exam', 'Grade 1 Fee'])
    expect(requests.find((r) => r.grade === '2')?.feeStructureIds).toEqual(['Exam'])
  })

  it('finishes the check when the fee list comes back as a new copy of the same fees', async () => {
    h.freshFees = true
    await readyOneGrade()
    expect(generateButton()).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('warns when a grade gets no tuition fee', async () => {
    h.roster = [student('c', 'Chandra', '2')]
    renderBatch()
    fireEvent.click(gradeButton('2'))
    pickFee('Exam')
    await choosePeriod()
    expect(await screen.findByText('generateInvoices.batch.noTuition')).toBeInTheDocument()
  })

  it('sends picked students by id', async () => {
    h.roster = [student('a', 'Asha', '1'), student('b', 'Bikram', '1')]
    renderBatch()
    fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.batch.pickStudents' }))
    fireEvent.change(screen.getByPlaceholderText('generateInvoices.batch.searchPlaceholder'), { target: { value: 'Bik' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'generateInvoices.batch.selectStudent|Bikram' }))
    pickFee('Exam')
    await choosePeriod()
    await checked()
    fireEvent.click(generateButton())

    expect(lastCall()[0].data).toMatchObject({ selectionMode: 'students', studentIds: ['b'] })
  })

  it('asks before generating for more than 100 students', async () => {
    await readyOneGrade(Array.from({ length: 101 }, (_, i) => student(`s${i}`, `Student ${i}`, '3')))
    fireEvent.click(generateButton())

    expect(h.generate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('generateInvoices.batch.confirmAction'))
    expect(h.generate).toHaveBeenCalledTimes(1)
  })
})

describe('Batch — the Idempotency-Key', () => {
  const keys = () => h.generate.mock.calls.map(([arg]) => (arg as { options: { idempotencyKey: string } }).options.idempotencyKey)

  it('reuses the key while the first request has no answer', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    fireEvent.click(generateButton())
    expect(keys()[0]).toBe(keys()[1])
  })

  it('takes a new key after the server answered with an error', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onError({ response: { status: 400, data: { message: 'No students resolved' } } }))
    fireEvent.click(generateButton())
    expect(keys()[0]).not.toBe(keys()[1])
  })

  it.each([504, 502])('keeps the key after a %i, which the run may have outlived', async (status) => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onError({ response: { status, data: { message: 'Gateway Timeout' } } }))
    fireEvent.click(generateButton())
    expect(keys()[0]).toBe(keys()[1])
  })

  it('keeps the key, and says so, while the server is still running it', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onError({ response: { status: 409, data: { code: 'IDEMPOTENCY_REQUEST_IN_FLIGHT' } } }))
    expect(screen.getByText('generateInvoices.batch.inFlight')).toBeInTheDocument()
    fireEvent.click(generateButton())
    expect(keys()[0]).toBe(keys()[1])
  })
})

describe('Batch — after generating', () => {
  it("reports the server's total as billed when the check came from the server", async () => {
    const taxedLine = { feeStructureId: 'Exam', kind: 'fee', name: 'Exam', amount: 1000, discount: 0, taxAmount: 130, total: 1130 }
    h.previews = {
      '1': {
        studentCount: 2,
        eligibleCount: 2,
        duplicateCount: 0,
        estimatedDurationSec: 1,
        students: [billable('a', 1130, { lines: [taxedLine] }), billable('b', 1130, { lines: [taxedLine] })],
        totals: { invoices: 2, students: 2, total: 2260 },
      },
    }
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onSuccess({ mode: 'sync', generated: 2, skipped: 0, errors: [], invoiceIds: ['i1', 'i2'] }))

    await screen.findByText('generateInvoices.result.title')
    expect(screen.getByText('generateInvoices.result.totalSub')).toBeInTheDocument()
    expect(screen.queryByText('generateInvoices.result.totalUnknown')).toBeNull()
  })

  it('never calls the page estimate "Total billed"', async () => {
    // No server answer: the panel total is the page's own estimate.
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onSuccess({ mode: 'sync', generated: 2, skipped: 0, errors: [], invoiceIds: ['i1', 'i2'] }))

    await screen.findByText('generateInvoices.result.title')
    expect(screen.getByText('generateInvoices.result.totalUnknown')).toBeInTheDocument()
    expect(screen.queryByText('generateInvoices.result.totalSub')).toBeNull()
  })

  it('issues the drafts the server reported, and offers to finish the ones left', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() =>
      lastCall()[1].onSuccess({
        mode: 'sync',
        generated: 2,
        skipped: 1,
        errors: ['Something failed for a student'],
        invoiceIds: ['i1', 'i2'],
        skippedStudents: [{ studentId: 'b', reason: 'duplicate', invoiceId: 'old-1' }],
      }),
    )

    await screen.findByText('generateInvoices.result.title')
    expect(screen.getByText('generateInvoices.result.reasonDuplicate')).toBeInTheDocument()
    // Plain-text failures name no student, so there is nothing to retry by id.
    expect(screen.queryByText('generateInvoices.result.retryFailed')).toBeNull()

    fireEvent.click(screen.getByText('generateInvoices.result.issueAll'))
    const [args, handlers] = h.issue.mock.calls[0] as [{ invoiceIds: string[] }, { onSuccess: (r: unknown) => void; onSettled: () => void }]
    expect(args.invoiceIds).toEqual(['i1', 'i2'])
    act(() => {
      handlers.onSuccess({ issued: 1, failedIds: ['i2'] })
      handlers.onSettled()
    })
    fireEvent.click(screen.getByText('generateInvoices.result.issueRemaining'))
    expect((h.issue.mock.calls[1][0] as { invoiceIds: string[] }).invoiceIds).toEqual(['i2'])
  })

  it('keeps the first result when retrying named failures, and merges the drafts', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    h.job = undefined
    act(() =>
      lastCall()[1].onSuccess({
        mode: 'sync',
        generated: 1,
        skipped: 0,
        errors: [{ studentId: 'b', reason: 'timeout' }],
        invoiceIds: ['i1'],
      }),
    )
    fireEvent.click(await screen.findByText('generateInvoices.result.retryFailed'))
    expect(screen.getByText('generateInvoices.result.title')).toBeInTheDocument()
    expect(lastCall()[0].data).toMatchObject({ selectionMode: 'students', studentIds: ['b'] })
    act(() => lastCall()[1].onSuccess({ mode: 'sync', generated: 1, skipped: 0, errors: [], invoiceIds: ['i2'] }))

    fireEvent.click(await screen.findByText('generateInvoices.result.issueAll'))
    expect((h.issue.mock.calls[0][0] as { invoiceIds: string[] }).invoiceIds).toEqual(['i1', 'i2'])
  })

  it('shows a background run, and leaves for the drafts list on request', async () => {
    await readyOneGrade()
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onSuccess({ mode: 'async', jobId: 'job-1' }))

    await screen.findByText('generateInvoices.batch.runningTitle')
    fireEvent.click(screen.getByText('generateInvoices.batch.runInBackground'))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices', search: { status: 'draft' } })
  })

  it('points to the drafts list when a background run reported no ids', async () => {
    await readyOneGrade()
    h.job = { jobId: 'job-1', status: 'succeeded', totalRecords: 2, succeeded: 2, failed: 0, skipped: 0, createdAt: '', updatedAt: '' }
    fireEvent.click(generateButton())
    act(() => lastCall()[1].onSuccess({ mode: 'async', jobId: 'job-1' }))

    await screen.findByText('generateInvoices.result.title')
    expect(screen.queryByText('generateInvoices.result.issueAll')).toBeNull()
    expect(screen.getByText('generateInvoices.result.issueUnavailable')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.result.reviewDrafts').closest('a')).toHaveAttribute('href', '/invoices?status=draft')
  })
})
