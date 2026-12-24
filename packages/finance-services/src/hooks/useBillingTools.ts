/**
 * Billing tools the server gets in its next release. Until then, and while a
 * school's switch for one is off, its read says `off`: show nothing for it.
 *
 * The types here are the one local copy of each contract, taken from the edforge
 * pull request at the commit named in its heading. `unpublished-types.test.ts`
 * fails when @aibrains/shared-types has them: import those and delete these.
 */
import { useState } from 'react'
import { apiGet, apiPost, apiPut } from '@edforge/api-client'
import { IDEMPOTENCY_HEADER, IdempotencyKeys } from '@edforge/api-client/idempotency'
import { given, metaFor, seg, useKindRead, useKindWrite, type Access, type Id, type KindRead } from '@edforge/api-client/hooks'
import type { DashboardSummary, InitiatePaymentResponse, PaymentGateway, VerifyPaymentResponse } from '@edforge/types'
import { getDashboardSummary } from '../services/payments.service'
import { gatewayKeys } from './usePaymentGateways'
import { paymentKeys, type DashboardSummaryFilters } from './usePayments'

const quiet = metaFor()
const base = (schoolId: Id) => `/finance/schools/${seg(schoolId ?? '')}`

export const billingToolKeys = {
  counterMethods: (schoolId: Id) => [...gatewayKeys.all, 'counter-methods', schoolId] as const,
  // Under `invoices`, so issuing or cancelling a bill checks again.
  draftDuplicates: (schoolId: Id, run: DraftRun) => [...paymentKeys.invoices(schoolId ?? ''), 'draft-duplicates', run] as const,
  decisions: (schoolId: Id, studentId?: string) => ['billed-twice', schoolId, 'decisions', studentId ?? null] as const,
}

/** Sends with one key per body, kept until the server answers, so a retry can't do it twice. */
function useKeyedSend() {
  const [keys] = useState(() => new IdempotencyKeys())
  return async function send<Result>(url: string, body: object, meta = quiet): Promise<Result> {
    try {
      const answer = await apiPost<Result>(url, body, { ...meta, headers: { [IDEMPOTENCY_HEADER]: keys.keyFor([url, body]) } })
      keys.settle([url, body])
      return answer
    } catch (error) {
      keys.settle([url, body], error)
      throw error
    }
  }
}

// ── Counter methods (#2358): PR 2414 at 3c6fe23e24f80937cd690a80b3aa1662dd887018 ──

export type CounterMethod = 'cash' | 'cheque' | 'bank_transfer'

export interface CounterMethods {
  schoolId: string
  /** The school uses this setting. When false every method is on, whatever was saved. */
  switchOn: boolean
  saved: boolean
  methods: Record<CounterMethod, boolean>
  updatedAt?: string
  version?: number
}

export function useCounterMethods(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: billingToolKeys.counterMethods(schoolId),
    fetch: () => apiGet<CounterMethods>(`${base(schoolId)}/payment-gateways/counter-methods`, undefined, quiet),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}

/** Send the `version` that was read, so two people can't undo each other. */
export function useSaveCounterMethods(schoolId: Id) {
  return useKindWrite(
    (body: Pick<CounterMethods, 'methods' | 'version'>) => apiPut<CounterMethods>(`${base(schoolId)}/payment-gateways/counter-methods`, body, quiet),
    [billingToolKeys.counterMethods(schoolId)],
  )
}

// ── Fees a run's drafts would charge twice (#2361): PR 2417 at a564a5706af8457c8245491a6535b8f00c76fa94 ──

export interface DraftRun {
  gradeLevel: string
  billingPeriod: string
  academicYear?: string
}

interface BillOfFee {
  invoiceId: string
  invoiceNumber: string
  status: string
  /** What this bill charges for the fee, not the bill's total. */
  amount: number
}

export interface DraftDuplicate {
  studentId: string
  studentName: string
  familyId?: string
  feeStructureId: string
  feeName: string
  reason: 'same_period' | 'one_time_repeat'
  billingPeriod?: string
  /** The drafts that would charge the fee again. */
  draftInvoices: BillOfFee[]
  clashingInvoices: BillOfFee[]
  keepInvoiceId: string
  extraAmount: number
}

export interface DraftDuplicates {
  schoolId: string
  gradeLevel: string
  billingPeriod: string
  draftCount: number
  studentCount: number
  familyCount: number
  /** False when families couldn't be read: `familyCount` then counts each student as one. */
  familiesKnown: boolean
  pairCount: number
  extraAmount: number
  items: DraftDuplicate[]
  /** Only part of the bills was read, so an empty list does not mean there are none. */
  truncated: boolean
}

export function useDraftDuplicates(schoolId: Id, run: DraftRun, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: billingToolKeys.draftDuplicates(schoolId, run),
    fetch: () => apiGet<DraftDuplicates>(`${base(schoolId)}/invoices/draft-duplicates`, given(run), quiet),
    ready: !!schoolId && !!run.gradeLevel && !!run.billingPeriod, canRead, staleTime: 0, awaitsRelease: true,
  })
}

// ── Decisions on bills that charged a fee twice (#2362): PR 2416 at 217312629b0cda734b8691f440a7744d5bf90369 ──

export interface BilledPair {
  studentId: string
  feeStructureId: string
  invoiceIds: string[]
}

export interface BilledTwiceDecision extends BilledPair {
  pairKey: string
  schoolId: string
  decision: 'keep_both' | 'void_requested'
  /** `waiting`: the principal has not decided the void. */
  state: 'settled' | 'waiting'
  reason: string
  voidInvoiceId: string | null
  voidRequestId: string | null
  decidedBy: string
  decidedByRole: string | null
  decidedAt: string
  version: number
}

export type DecideBilledTwice = BilledPair & { reason: string } & ({ decision: 'keep_both' } | { decision: 'void_requested'; voidInvoiceId: string })

export function useBilledTwiceDecisions(schoolId: Id, { studentId, canRead }: Access & { studentId?: string } = {}) {
  return useKindRead({
    queryKey: billingToolKeys.decisions(schoolId, studentId),
    fetch: () => apiGet<{ items: BilledTwiceDecision[]; truncated: boolean }>(`${base(schoolId)}/billed-twice/decisions`, given({ studentId }), quiet),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}

const pairId = ({ studentId, feeStructureId, invoiceIds }: BilledPair) => JSON.stringify([studentId, feeStructureId, [...new Set(invoiceIds)].sort()])

/** The decision about exactly these bills. A third bill makes it a new pair, so an old answer never hides it. */
export function decisionFor(decisions: readonly BilledTwiceDecision[], pair: BilledPair): BilledTwiceDecision | undefined {
  const wanted = pairId(pair)
  return decisions.find((decision) => pairId(decision) === wanted)
}

/** Records the decision only. It never cancels a bill: the principal decides that. */
export function useDecideBilledTwice(schoolId: Id) {
  const send = useKeyedSend()
  return useKindWrite((body: DecideBilledTwice) => send<BilledTwiceDecision>(`${base(schoolId)}/billed-twice/decisions`, body), [['billed-twice', schoolId], ['approvals-inbox']])
}

// ── Still owed, by class (#2365): PR 2415 at ffe49a022cf8507afa6e46df3bdca9ba05deff83 ──

export interface OwedBySection {
  gradeLevel: string
  /** Null when the student's class that year isn't known. */
  section: string | null
  invoiceCount: number
  totalInvoiced: number
  totalCollected: number
  outstanding: number
}

export interface SectionsOwed {
  /** Null when the server could not split by class: show by grade instead. */
  sections: OwedBySection[] | null
  year: { academicYearId: string; academicYear: string } | null
}

type SummaryBySection = DashboardSummary & { bySection?: OwedBySection[]; bySectionYear?: SectionsOwed['year'] }

/** From the same request as `useDashboardSummary`, so the classes add up to its totals. */
export function useOwedBySection(schoolId: Id, filters?: DashboardSummaryFilters, { canRead }: Access = {}): KindRead<SectionsOwed> {
  const read = useKindRead({
    queryKey: paymentKeys.dashboard(schoolId ?? '', filters),
    fetch: () => getDashboardSummary(schoolId ?? '', filters) as Promise<SummaryBySection>,
    ready: !!schoolId, canRead,
  })
  return { ...read, data: read.data && { sections: read.data.bySection ?? null, year: read.data.bySectionYear ?? null } }
}

// ── One online payment for several bills (#2366): PR 2418 at 037b59fe5b692637f72637e64616e3f38e3c4d48 ──

export interface BillShare {
  invoiceId: string
  amount: number
}

export interface PayBillsRequest {
  gateway: PaymentGateway
  /** 2 to 20 different bills. For one bill use `useInitiatePayment`. */
  applications: BillShare[]
  returnUrl: string
  cancelUrl: string
  currency?: string
}

export interface PayBillsStarted extends InitiatePaymentResponse {
  paymentId: string
  amount: number
  /** Oldest due first: the order the money is applied in. */
  applications: (BillShare & { targetType: 'invoice' })[]
}

/** The server wants the total to match its parts exactly, so it is added up here in hundredths. */
const totalOf = (shares: readonly BillShare[]) => shares.reduce((sum, { amount }) => sum + Math.round(amount * 100), 0) / 100

/**
 * Opens the gateway. Nothing is paid until `useVerifyPayment` says so. Offer it
 * only where `useEnabledGateways` lists a gateway: none does before the release.
 * FEATURE_DISABLED means this school pays one bill at a time (`useInitiatePayment`).
 */
export function usePayBills(schoolId: Id, { role }: Pick<Access, 'role'> = {}) {
  const send = useKeyedSend()
  return useKindWrite(
    (request: PayBillsRequest) => send<PayBillsStarted>(`${base(schoolId)}/payments/initiate-multi`, { ...request, amount: totalOf(request.applications) }, metaFor(role)),
    // A refusal means a bill changed since it was read.
    [paymentKeys.invoices(schoolId ?? ''), [...paymentKeys.all, 'family-open-invoices', schoolId ?? '']],
  )
}

type PaidBill = VerifyPaymentResponse['invoice']

/** Every bill a checked payment went to, one or several. */
export function paidBills(verified: VerifyPaymentResponse & { invoices?: PaidBill[] }): PaidBill[] {
  return verified.invoices ?? [verified.invoice]
}
