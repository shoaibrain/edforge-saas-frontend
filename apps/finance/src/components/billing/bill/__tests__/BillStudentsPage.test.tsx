/**
 * Bill students: one page for a child or whole grades. A child opens with
 * the term's due fees ticked and the server's dry run as the paper; several
 * months make one invoice per month; billed months can't be picked; grades
 * confirm once, make drafts with bulk-generate and issue what was made.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  generate: vi.fn(),
  bulk: vi.fn(),
  issue: vi.fn(),
  invoices: [] as unknown[],
  previewDto: null as unknown,
  job: vi.fn(),
  roster: [] as unknown[],
  draftTotals: { count: 0, amount: 0 },
  summaryArgs: [] as unknown[],
  labCovered: false,
  labNotAssigned: false,
  previewBlockers: [] as unknown[],
  checkFails: false,
  /** The server's check is still out, or the roster behind the picked grades is still being read. */
  checkOut: false,
  rosterLoading: false,
  recheck: vi.fn(),
  lastPaid: null as string | null,
}))

const fee = (id: string, name: string, frequency: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id, schoolId: 's-1', name, feeType: 'tuition', amount, frequency, gradeLevels: [], isActive: true, academicYear: '2083', academicYearId: 'y-2083', taxRate: 0, ...extra,
})
const FEES = [fee('tech', 'Technology Fee', 'quarterly', 1000), fee('lab', 'Computer Lab Fee', 'monthly', 2000), fee('adm', 'Admission Fee', 'one_time', 20000), fee('probe', 'CP4 probe fee', 'quarterly', 5)]

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true, usePermission: () => true }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useGradingPeriods: () => ({ data: [
      { termId: 't1', name: 'First Term', periodType: 'term', startDate: '2026-04-14', endDate: '2026-08-16' },
      { termId: 't2', name: 'Second Term', periodType: 'term', startDate: '2026-08-17', endDate: '2026-12-15' },
      { termId: 't3', name: 'Third Term', periodType: 'term', startDate: '2026-12-16', endDate: '2027-04-13' },
    ] }),
    useFeeStructures: () => ({ data: FEES, isLoading: false }),
    useSchoolFamilies: () => ({ data: [] }),
    useLoadSchoolFamilies: () => () => {},
    useFamiliesMembers: () => [],
    useGradeCounts: () => ({ data: [{ gradeLevel: '9', count: 15 }, { gradeLevel: '10', count: 16 }] }),
    useEnrolledStudents: () => (h.rosterLoading ? { data: undefined, isLoading: true } : { data: h.roster, isLoading: false }),
    useSearchStudents: () => ({ data: [] }),
    useStudentFamily: () => ({ data: { family: null, siblings: [] } }),
    useStudentPayables: (_s: string, id: string | null) => ({ data: id ? { openInvoices: [], previousBalanceRemaining: 0, billedFees: [], account: h.lastPaid ? { lastPaymentDate: h.lastPaid } : null, invoices: h.invoices.filter((i) => (i as { studentId: string }).studentId === id) } : undefined, isLoading: false }),
    useStudentBillableFees: () => ({
      data: { gradeLevel: '9', fees: [
        { feeStructureId: 'tech', applies: true, autoAppliedAtEnrollment: false },
        h.labNotAssigned
          ? { feeStructureId: 'lab', applies: false, notApplicableReason: 'not_assigned', autoAppliedAtEnrollment: false }
          : { feeStructureId: 'lab', applies: true, autoAppliedAtEnrollment: false, ...(h.labCovered ? { agreementCovered: { agreementId: 'agr-1' } } : {}) },
        { feeStructureId: 'adm', applies: true, autoAppliedAtEnrollment: false, billed: { invoiceId: 'i0', invoiceNumber: 'INV-0018', status: 'issued' } },
        { feeStructureId: 'probe', applies: true, autoAppliedAtEnrollment: false },
      ] },
      isLoading: false,
    }),
    useInvoicePreview: (_s: string, dto: unknown) => {
      h.previewDto = dto
      return { data: dto ? { lines: [{ kind: 'fee', feeStructureId: 'tech', name: 'Technology Fee', amount: 1000, discount: 0, taxAmount: 0, total: 1000 }], subtotal: 1000, discountTotal: 0, taxTotal: 0, total: 1000, blockers: h.previewBlockers } : undefined, isFetching: false, isError: false }
    },
    useGenerateInvoice: () => ({ mutateAsync: h.generate }),
    useBulkGenerateInvoices: () => ({ mutateAsync: h.bulk }),
    useBulkPreviewByGrade: (_s: string, groups: Array<{ grade: string }>, _p: unknown, options?: { enabled?: boolean }) => (h.checkOut || h.rosterLoading ? { data: undefined, isFetching: !!options?.enabled, isError: false } : h.checkFails ? { data: undefined, isFetching: false, isError: true, refetch: h.recheck } : {
      data: groups.map((g) => ({ grade: g.grade, preview: { studentCount: 2, eligibleCount: 2, duplicateCount: 0, estimatedDurationSec: 1, students: [
        { studentId: `${g.grade}-a`, billingSource: 'standard', status: 'billable', total: 1000, lines: [{ kind: 'fee', feeStructureId: 'tech', name: 'Technology Fee', amount: 1000, discount: 0, taxAmount: 0, total: 1000 }] },
        { studentId: `${g.grade}-b`, billingSource: 'standard', status: 'billable', total: 1000, lines: [{ kind: 'fee', feeStructureId: 'tech', name: 'Technology Fee', amount: 1000, discount: 0, taxAmount: 0, total: 1000 }] },
      ] } })),
      isFetching: false,
      isError: false,
    }),
    useIssueInvoicesInChunks: () => ({ mutateAsync: h.issue }),
    useCancelInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDashboardSummary: (...args: unknown[]) => {
      h.summaryArgs = args
      return { data: { draftTotals: h.draftTotals } }
    },
    getInvoiceGenerateJob: (...a: unknown[]) => h.job(...a),
  }
})
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', dateFormat: 'YYYY-MM-DD', calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu', numberFormat: 'south_asian' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: Record<string, string> }) => <a href={`${to}?${new URLSearchParams(search)}`}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

import { BillStudentsPage } from '../BillStudentsPage'

beforeEach(() => {
  h.navigate.mockReset()
  h.generate.mockReset().mockImplementation(async ({ data }: { data: { billingPeriod: string } }) => ({ id: `inv-${data.billingPeriod}` }))
  h.bulk.mockReset().mockResolvedValue({ mode: 'sync', generated: 4, skipped: 0, invoiceIds: ['a', 'b', 'c', 'd'] })
  h.issue.mockReset().mockResolvedValue({ issued: 4, failedIds: [] })
  h.invoices = []
  h.labCovered = false
  h.labNotAssigned = false
  h.previewBlockers = []
  h.checkFails = false
  h.checkOut = false
  h.rosterLoading = false
  h.recheck.mockReset()
  h.lastPaid = null
  h.draftTotals = { count: 0, amount: 0 }
  h.roster = ['9-a', '9-b', '10-a', '10-b'].map((id) => ({ studentId: id, fullName: `Student ${id}`, currentGradeLevel: id.split('-')[0] }))
})

/** The dock says why it can't issue until the server's check of what is on screen is in. */
const dockReady = () =>
  waitFor(() => expect(document.querySelector('#task-commit-blocked')).toBeNull(), { timeout: 3000 })

const aashik = { studentId: 'stu-1', studentName: 'Aashik Gupta' }

describe('Bill students: one child', () => {
  it('opens on the term the school is in, with its due fees ticked and test fees hidden', async () => {
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(screen.getByRole('button', { name: /Second Term/, pressed: true })).toBeTruthy()
    expect(screen.getAllByText('Second Term 2083').length).toBeGreaterThan(0)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    expect(screen.queryByText('CP4 probe fee')).toBeNull()
    expect(screen.getByText('1 test fee hidden')).toBeTruthy()
    expect(screen.getByText(/Already billed/)).toBeTruthy()
  })

  it('issues one invoice for the label with autoIssue and the generated period', async () => {
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Issue invoice' }))
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(1))
    const { data, idempotencyKey } = h.generate.mock.calls[0]![0]
    expect(data).toMatchObject({ studentId: 'stu-1', billingPeriod: 'Second Term 2083', feeStructureIds: ['tech'], autoIssue: true, academicYear: '2083' })
    expect(idempotencyKey).toBeTruthy()
    expect(await screen.findByText('1 invoice issued')).toBeTruthy()
  })

  it('a one-off charge alone is billed with no fee', async () => {
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    for (const box of screen.getAllByRole('checkbox', { name: /^Bill / })) if ((box as HTMLInputElement).checked) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: /One-off charge/ }))
    const dialog = screen.getByRole('dialog')
    const [name, amount] = within(dialog).getAllByRole('textbox')
    fireEvent.change(name!, { target: { value: 'Picnic' } })
    fireEvent.change(amount!, { target: { value: '500' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Issue invoice' }))
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(1))
    expect(h.generate.mock.calls[0]![0].data).toMatchObject({
      billingPeriod: 'Second Term 2083', feeStructureIds: [], customLineItems: [{ name: 'Picnic', amount: 500 }],
    })
  })

  it('several months make one invoice per month', async () => {
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    fireEvent.click(screen.getByRole('button', { name: /^Mangsir/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Poush/ }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Computer Lab Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Keep as draft' }))
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(2))
    expect(h.generate.mock.calls.map((c) => c[0].data.billingPeriod)).toEqual(['Mangsir 2083', 'Poush 2083'])
    expect(h.generate.mock.calls[0]![0].data.autoIssue).toBeUndefined()
  })

  it('a fee an active agreement covers starts ticked and is sent, so the server prices it by the agreement', async () => {
    h.labCovered = true
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    fireEvent.click(screen.getByRole('button', { name: /^Mangsir/ }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Computer Lab Fee' }) as HTMLInputElement).checked).toBe(true))
    expect(screen.getByText('priced by the family agreement')).toBeTruthy()
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Keep as draft' }))
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(1))
    const call = h.generate.mock.calls[0]![0]
    expect(call.data.feeStructureIds).toContain('lab')
    expect(call.overrideAgreement).toBeUndefined()
  })

  it('an opt-in fee the student is not assigned to starts unticked and says why', async () => {
    h.labNotAssigned = true
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    fireEvent.click(screen.getByRole('button', { name: /^Mangsir/ }))
    const group = await screen.findByText(/Doesn.t apply/)
    expect(screen.queryByRole('checkbox', { name: 'Bill Computer Lab Fee', checked: true })).toBeNull()
    fireEvent.click(within(group.closest('li')!).getByRole('button', { name: 'Show' }))
    expect(screen.getByText('not assigned to this student')).toBeInTheDocument()
  })

  it('words a FEE_NOT_ASSIGNED refusal instead of showing the server text', async () => {
    h.previewBlockers = [{ code: 'FEE_NOT_ASSIGNED', message: 'raw server text' }]
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    await waitFor(() => expect(screen.getAllByText(/not assigned to an optional fee/).length).toBeGreaterThan(0))
    expect(screen.queryByText('raw server text')).toBeNull()
  })

  it('an active agreement opens the override dialog; the override retries with the reason', async () => {
    h.generate.mockRejectedValueOnce({ response: { status: 409, data: { code: 'AGREEMENT_ACTIVE', agreementId: 'agr-1', coveredFeeTypes: ['tuition'] } } })
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Issue invoice' }))
    const dialog = await screen.findByRole('dialog', { name: 'Override active agreement' })
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Agreement ended last month' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Override & generate' }))
    await waitFor(() => expect(h.generate).toHaveBeenCalledTimes(2))
    expect(h.generate.mock.calls[1]![0]).toMatchObject({ overrideAgreement: true, overrideReason: 'Agreement ended last month', data: { billingPeriod: 'Second Term 2083' } })
    expect(await screen.findByText('1 invoice issued')).toBeTruthy()
  })

  it('a fee already on the child\'s draft for the label is not offered again', async () => {
    h.invoices = [{ id: 'd1', studentId: 'stu-1', status: 'draft', academicYear: '2083', billingPeriod: 'Second Term 2083', invoiceNumber: 'INV-D1', lineItems: [{ feeStructureId: 'tech' }], amountPaid: 0, grandTotal: 1000 }]
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(await screen.findByText(/Already has a Second Term 2083 draft/)).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Bill Technology Fee' })).toBeNull())
    expect(screen.getByText(/Already billed/)).toBeTruthy()
  })

  it("counts the year's drafts from the server summary, not from the year's invoices", () => {
    h.invoices = [{ id: 'd1', studentId: 'stu-9', status: 'draft', academicYear: '2083', billingPeriod: 'First Term 2083', invoiceNumber: 'INV-D1', lineItems: [], amountPaid: 0, grandTotal: 1000 }]
    h.draftTotals = { count: 7, amount: 9000 }
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(h.summaryArgs).toEqual(['s-1', { academicYear: '2083' }, { enabled: true }])
    expect(screen.getByText('7 drafts')).toBeTruthy()
    expect(screen.queryByText('1 draft')).toBeNull()
  })

  it("opens the year's drafts, not one month's draft list", () => {
    h.draftTotals = { count: 7, amount: 9000 }
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(screen.getByText('7 drafts').closest('a')?.getAttribute('href')).toBe('/invoices?flag=drafts')
  })

  it('shows no drafts link when the server counts none', () => {
    h.invoices = [{ id: 'd1', studentId: 'stu-9', status: 'draft', academicYear: '2083', billingPeriod: 'First Term 2083', invoiceNumber: 'INV-D1', lineItems: [], amountPaid: 0, grandTotal: 1000 }]
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(screen.queryByText('waiting to be issued')).toBeNull()
  })

  it('opens, with no drafts link, when the summary carries no draft totals (#976 QA P1-3)', () => {
    h.draftTotals = undefined as unknown as typeof h.draftTotals
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Bill students' })).toBeInTheDocument()
    expect(screen.queryByText('waiting to be issued')).toBeNull()
  })

  it("says when the child last paid from their account, not from the school's payments (S4-07)", () => {
    h.lastPaid = '2026-11-12T18:30:00.000Z'
    const { unmount } = render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    const lastPaid = () => screen.getByText('Last paid').nextElementSibling?.textContent
    // 18:30 UTC on 12 Nov is past midnight in Kathmandu: the school's day is 13 Nov (Kartik 27, 2083).
    expect(lastPaid()).toMatch(/27/)
    unmount()
    h.lastPaid = null
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(lastPaid()).toBe('—')
  })

  it("a draft of last year is not this year's draft", async () => {
    h.invoices = [{ id: 'd0', studentId: 'stu-1', status: 'draft', academicYear: '2082', billingPeriod: 'Second Term 2083', invoiceNumber: 'INV-D0', lineItems: [{ feeStructureId: 'tech' }], amountPaid: 0, grandTotal: 1000 }]
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    expect(screen.queryByText(/Already has a Second Term 2083 draft/)).toBeNull()
  })

  it('a month already billed for the child can not be picked', () => {
    h.invoices = [{ id: 'x', studentId: 'stu-1', status: 'issued', academicYear: '2083', billingPeriod: 'Kartik 2083', invoiceNumber: 'INV-K', lineItems: [], amountPaid: 0, grandTotal: 1 }]
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect((screen.getByRole('button', { name: /^Kartik/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Bill students: a class whose check could not be read', () => {
  it('says so, offers it again, shows no total and lets nothing be made', async () => {
    h.checkFails = true
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await screen.findByText(en.bill.preview.failed)
    await waitFor(() => expect(document.querySelector('#task-commit-blocked')?.textContent).toBe(en.bill.blocked.checkFailed), { timeout: 3000 })
    expect(screen.queryByText(/new invoices?$/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Issue/ }))
    fireEvent.click(screen.getByRole('button', { name: /drafts?$/i }))
    expect(h.bulk).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Issue them' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /try again|retry/i }))
    expect(h.recheck).toHaveBeenCalled()
  })
})

describe('Bill students: many students go in groups of 25', () => {
  it('30 students are sent as 25 and 5, and every draft is issued', async () => {
    h.roster = Array.from({ length: 30 }, (_, i) => ({ studentId: `9-${i}`, fullName: `S ${i}`, currentGradeLevel: '9' }))
    h.bulk.mockReset().mockImplementation(async ({ data }: { data: { studentIds: string[] } }) => ({ mode: 'sync', generated: data.studentIds.length, skipped: 0, invoiceIds: data.studentIds.map((id) => `inv-${id}`) }))
    h.issue.mockResolvedValue({ issued: 30, failedIds: [] })
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: /^Issue \d+/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue them' }))
    await waitFor(() => expect(h.issue).toHaveBeenCalled())
    expect(h.bulk.mock.calls.map((c) => c[0].data.studentIds.length)).toEqual([25, 5])
    expect(new Set(h.bulk.mock.calls.map((c) => c[0].options.idempotencyKey)).size).toBe(2)
    expect(h.issue.mock.calls[0]![0].invoiceIds).toHaveLength(30)
  })

  it('a later group refused keeps what the first made, and says where it stopped', async () => {
    h.roster = Array.from({ length: 30 }, (_, i) => ({ studentId: `9-${i}`, fullName: `S ${i}`, currentGradeLevel: '9' }))
    h.bulk.mockReset()
      .mockResolvedValueOnce({ mode: 'sync', generated: 25, skipped: 0, invoiceIds: Array.from({ length: 25 }, (_, i) => `inv-${i}`) })
      .mockRejectedValueOnce({ response: { status: 403 } })
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Save as drafts' }))
    expect(await screen.findByText('25 drafts made')).toBeTruthy()
    expect(screen.getByText(/The server refused this request.*The bills above were made/)).toBeTruthy()
  })
})

describe('Bill students: a run the server moves to the background', () => {
  it('waits for the job, then issues the drafts it made', async () => {
    h.bulk.mockResolvedValue({ mode: 'async', jobId: 'job-1' })
    h.job.mockReset().mockResolvedValue({ status: 'succeeded', succeeded: 4, skipped: 0, failed: 0, invoiceIds: ['a', 'b', 'c', 'd'] })
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Issue 4' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue them' }))
    await waitFor(() => expect(h.issue).toHaveBeenCalledWith({ invoiceIds: ['a', 'b', 'c', 'd'] }))
    expect(h.job).toHaveBeenCalledWith('job-1')
  })

  it('a job whose progress cannot be read says the drafts may exist, never "0 made"', async () => {
    h.bulk.mockResolvedValue({ mode: 'async', jobId: 'job-2' })
    h.job.mockReset().mockRejectedValue({ response: { status: 403 } })
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Save as drafts' }))
    expect(await screen.findByText(/being made in the background/)).toBeTruthy()
  })
})

describe('Bill students: whole grades', () => {
  it('confirms once, makes drafts for the grades, then issues them', async () => {
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
    const aside = screen.getByRole('complementary', { name: 'What goes out' })
    expect(within(aside).getByText('4 new invoices')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Issue 4' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue them' }))
    await waitFor(() => expect(h.issue).toHaveBeenCalledWith({ invoiceIds: ['a', 'b', 'c', 'd'] }))
    expect(h.bulk).toHaveBeenCalledTimes(1)
    expect(h.bulk.mock.calls[0]![0].data).toMatchObject({ selectionMode: 'students', studentIds: ['9-a', '9-b', '10-a', '10-b'], billingPeriod: 'Second Term 2083', feeStructureIds: ['tech'] })
    expect(await screen.findByText('4 invoices issued')).toBeTruthy()
  })

  it.each([
    ['the server’s check is out', 'checkOut'],
    ['the students of the grades are being read', 'rosterLoading'],
  ] as const)('shows no count and no amount while %s', async (_name, wait) => {
    h[wait] = true
    const page = render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    const aside = screen.getByRole('complementary', { name: 'What goes out' })
    expect(aside.textContent).not.toMatch(/new invoice|NPR/)
    expect(aside.querySelector('[data-skeleton]')).toBeTruthy()
    h[wait] = false
    page.rerender(<BillStudentsPage schoolId="s-1" />)
    await dockReady()
    expect(within(aside).getByText('4 new invoices')).toBeTruthy()
    expect(aside.querySelector('[data-skeleton]')).toBeNull()
  })
})

describe('Bill students: a one-off charge for whole grades', () => {
  it('goes to everyone picked with no fee ticked', async () => {
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    for (const box of screen.getAllByRole('checkbox', { name: /^Bill / })) if ((box as HTMLInputElement).checked) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: /One-off charge/ }))
    const dialog = screen.getByRole('dialog')
    const [name, amount] = within(dialog).getAllByRole('textbox')
    fireEvent.change(name!, { target: { value: 'Picnic' } })
    fireEvent.change(amount!, { target: { value: '500' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
    await dockReady()
    fireEvent.click(screen.getByRole('button', { name: 'Issue 4' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue them' }))
    await waitFor(() => expect(h.bulk).toHaveBeenCalledTimes(1))
    expect(h.bulk.mock.calls[0]![0].data).toMatchObject({ feeStructureIds: [], customLineItems: [{ name: 'Picnic', amount: 500 }] })
  })
})

describe('Bill students in the page kit (S8-12)', () => {
  it('has the page title as its one h1, with the way back, the drafts link and Cancel', () => {
    h.draftTotals = { count: 7, amount: 9000 }
    render(<BillStudentsPage schoolId="s-1" initial={aashik} />)
    expect(screen.getAllByRole('heading', { level: 1 }).map((n) => n.textContent)).toEqual(['Bill students'])
    expect(screen.getByRole('button', { name: 'Accounts' })).toBeTruthy()
    expect(screen.getByText('7 drafts')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })
})

describe('Bill students: before it goes out', () => {
  const pickAll = async () => {
    render(<BillStudentsPage schoolId="s-1" />)
    fireEvent.click(screen.getByRole('button', { name: '+ All grades · 31' }))
    await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Bill Technology Fee' }) as HTMLInputElement).checked).toBe(true))
    await dockReady()
  }

  it('shows what each student gets, one at a time, from the server’s check', async () => {
    await pickAll()
    const aside = screen.getByRole('complementary', { name: 'What goes out' })
    expect(within(aside).getByText('1 of 4 · Student 9-a')).toBeTruthy()
    fireEvent.click(within(aside).getByRole('button', { name: 'Next student' }))
    expect(within(aside).getByText('2 of 4 · Student 9-b')).toBeTruthy()
    expect(within(aside).getByText('4 students get an invoice')).toBeTruthy()
  })

  it('a run that issued only some offers exactly the rest', async () => {
    h.issue.mockReset().mockResolvedValueOnce({ issued: 2, failedIds: ['c', 'd'] }).mockResolvedValueOnce({ issued: 2, failedIds: [] })
    await pickAll()
    fireEvent.click(screen.getByRole('button', { name: 'Issue 4' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue them' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Issue the other 2' }))
    await waitFor(() => expect(h.issue).toHaveBeenLastCalledWith({ invoiceIds: ['c', 'd'] }))
    expect(await screen.findByText('4 invoices issued')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Issue the other/ })).toBeNull()
  })
})
