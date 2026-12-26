/**
 * Everything Take a payment reads and decides: who pays (a child, their
 * brothers and sisters, a family), what each child owes, the money typed,
 * how it spreads oldest first, and recording it in as many requests as the
 * receipt plan needs, each with its own idempotency key kept on retry.
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useOnlineStatus } from '@edforge/ui'
import { useFinanceFlag } from '@edforge/abac'
import { schoolDayOf } from '@edforge/date-utils'
import { useCurrency } from '@edforge/types/use-currency'
import {
  useFamiliesMembers,
  useFeeStructures,
  useInvoice,
  usePayerPayments,
  usePaymentsSummary,
  useRecordManualPayment,
  useSchoolFamilies,
  useStudentFamily,
  useStudentsPayables,
} from '@edforge/finance-services'
import { type FeeFrequency, type Invoice, type Payment, type RecordManualPaymentDto } from '@edforge/types'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { manualMethodsFor, manualMethodWord, paymentMethod, receivedOf, referenceRequired, type ManualMethod, type WhoToken } from '../../../lib/finance'
import { useSchoolArchetype } from '../../../hooks/useSchoolArchetype'
import { financeErrorMessage, paidDateRefusal } from '../../../lib/finance-error-messages'
import { parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { isFuturePaidDate } from '../../../utils/school-date'
import { allocate, defaultIncluded, owedLines, presets, receiptPlan, requestsFor, type Child } from './pay-model'
import { discountProblem, discountRefusal, withDiscounts, type InvoiceDiscount } from './counter-discount'
import { holdPayment, mayHaveRecorded, releasePayment, useHeldPayments } from '../../../lib/held-payment'
import { heldFor } from '../../shared/HeldPaymentNotice'

const ONCE: FeeFrequency[] = ['one_time', 'annual']
export type { ManualMethod }

export interface PaySearch {
  studentId?: string
  familyId?: string
  invoiceId?: string
  amount?: string
}

export interface PayResult {
  recorded: Payment[]
  /** Entries a failed request carried, when one failed; the requests before it were recorded. */
  failed?: { message: string; left: number; unsure?: boolean }
}

/**
 * `phone` keeps the counter inside the phone budget (spec §5.2, P6): no
 * school-wide family drain, no day summary and no payment history. On both,
 * "already paid today" reads the payer's account; the desktop shows the
 * payer's last 10 payments from one filtered read, never the school's list.
 */
export function useTakePayment(schoolId: string, search: PaySearch, { phone = false }: { phone?: boolean } = {}) {
  const carried = useCarriedName()
  const { t, i18n } = useTranslation('payments')
  const { formatWhole } = useCurrency(useFinanceSettings(), { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()

  const linked = useInvoice(schoolId, search.invoiceId ?? '')
  const [tokens, setTokens] = useState<WhoToken[]>(() =>
    search.familyId
      ? [{ kind: 'family', familyId: search.familyId, name: '' }]
      : search.studentId
        ? [{ kind: 'student', studentId: search.studentId, name: carried ?? '' }]
        : [],
  )
  // A link to one invoice opens on its student with only that invoice ticked.
  const fromInvoice = useRef(!!search.invoiceId)
  useEffect(() => {
    if (fromInvoice.current && linked.data && tokens.length === 0) setTokens([{ kind: 'student', studentId: linked.data.studentId, name: linked.data.studentName ?? '' }])
  }, [linked.data, tokens.length])

  const multiLeg = useFinanceFlag('finS5Contracts')
  const payer = tokens[0]
  // A family payer's name and contact come from the school's families; a child's from their family read.
  const families = useSchoolFamilies(phone ? '' : schoolId, { load: payer?.kind === 'family' })
  const firstStudent = payer?.kind === 'student' ? payer.studentId : null
  const family = useStudentFamily(schoolId, firstStudent)
  const familyId = payer?.kind === 'family' ? payer.familyId : (family.data?.family?.id ?? null)
  const familyInfo = families.data?.find((f) => f.id === familyId) ?? family.data?.family ?? null
  const members = useFamiliesMembers(schoolId, payer?.kind === 'family' ? [payer.familyId] : [])

  const people = useMemo(() => {
    const list = new Map<string, { studentId: string; name: string; grade?: string }>()
    if (payer?.kind === 'student') list.set(payer.studentId, { studentId: payer.studentId, name: payer.name, grade: payer.grade })
    for (const s of family.data?.siblings ?? []) if (!list.has(s.studentId)) list.set(s.studentId, { studentId: s.studentId, name: s.studentName, grade: s.gradeLevel })
    for (const m of members[0]?.data ?? []) if (!list.has(m.studentId)) list.set(m.studentId, { studentId: m.studentId, name: m.studentName })
    for (const tk of tokens.slice(1)) if (tk.kind === 'student' && !list.has(tk.studentId)) list.set(tk.studentId, { studentId: tk.studentId, name: tk.name, grade: tk.grade })
    return [...list.values()]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- members is a new array each render
  }, [tokens, family.data, members[0]?.data])

  const [left, setLeft] = useState<Set<string>>(new Set())
  const payables = useStudentsPayables(schoolId, people.map((p) => p.studentId))
  const feesQuery = useFeeStructures(schoolId)
  const onceFees = useMemo(() => new Set((Array.isArray(feesQuery.data) ? feesQuery.data : []).filter((f) => ONCE.includes(f.frequency)).map((f) => f.id)), [feesQuery.data])

  const payablesKey = payables.map((q) => q.dataUpdatedAt).join(',')
  const children: Child[] = useMemo(
    () =>
      people.map((p, i) => ({
        ...p,
        name: p.name || payables[i]?.data?.openInvoices[0]?.studentName || '',
        invoices: (payables[i]?.data?.openInvoices ?? []) as Invoice[],
        openingBalance: payables[i]?.data?.previousBalanceRemaining ?? 0,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payables changes with payablesKey
    [people, payablesKey],
  )
  const describe = (inv: Invoice) => {
    const items = inv.lineItems ?? []
    if (items.length === 0) return inv.billingPeriod ?? inv.invoiceNumber
    return items.length === 1 ? items[0]!.description : t('takePayment.owed.more', { first: items[0]!.description, count: items.length - 1 })
  }
  const owed = useMemo(() => owedLines(children.filter((c) => !left.has(c.studentId)), onceFees, today, describe), [children, left, onceFees, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const [discounts, setDiscounts] = useState<Map<string, InvoiceDiscount>>(new Map())
  const loading = !!payer && (payables.some((q) => q.isLoading) || family.isLoading)
  const failedToLoad = payables.some((q) => q.isError)

  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const signature = owed.map((l) => `${l.key}:${l.owed}`).join('|')
  useEffect(() => {
    setChosen(null)
    setDiscounts(new Map())
  }, [signature])
  const included = useMemo(() => {
    if (chosen) return chosen
    if (fromInvoice.current && search.invoiceId && owed.some((l) => l.key === search.invoiceId)) return new Set([search.invoiceId])
    return defaultIncluded(owed)
  }, [chosen, owed, search.invoiceId])
  // Only a ticked row's discount counts or goes out; an unticked row keeps it for when it is ticked again.
  const ticked = useMemo(() => new Map([...discounts].filter(([invoiceId]) => included.has(invoiceId))), [discounts, included])
  const discountIssues = owed
    .filter((l) => l.invoiceId && ticked.has(l.invoiceId))
    .map((l) => ({ invoiceId: l.invoiceId!, problem: discountProblem(l.owed, l.items ?? [], ticked.get(l.invoiceId!)) }))
    .filter((x) => x.problem)
  // An amount the line or the invoice cannot take is not shown off the totals; a missing reason only blocks Record.
  const active = useMemo(
    () => new Map([...ticked].filter(([invoiceId]) => !discountIssues.some((x) => x.invoiceId === invoiceId && x.problem?.kind !== 'reason'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- discountIssues follows ticked and owed
    [ticked, owed],
  )
  const lines = useMemo(() => withDiscounts(owed, active), [owed, active])

  const [received, setReceivedText] = useState(() => sanitizeAmountInput(String(search.amount ?? '')))
  // FIT-6: PABSON schools also record the Nepal wallets (recorded only, no wallet API).
  const methods = manualMethodsFor(useSchoolArchetype())
  const [chosenMethod, setMethod] = useState<ManualMethod>('cash')
  const method: ManualMethod = methods.includes(chosenMethod) ? chosenMethod : 'cash'
  const [reference, setReference] = useState('')
  const [paidDate, setPaidDate] = useState(today)
  const [notes, setNotes] = useState('')
  const amount = parseAmountInput(received)
  const allocation = allocate(lines, included, amount, paymentMethod(method))
  const plan = receiptPlan(lines, allocation.paying, multiLeg)

  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: !phone })
  // "Already paid today", on both counters (S3-11, W2-D1): the payer's account, from the read that
  // brings what they owe, carries the day of its last payment; no payment list is read.
  const payerAccount = payables[people.findIndex((p) => p.studentId === firstStudent)]?.data?.account ?? undefined
  const paidTodayOnAccount = !!payerAccount?.lastPaymentDate && schoolDayOf(payerAccount.lastPaymentDate, timeZone) === today
  // The desktop counter's last 10 payments of the payer (Q9): the family's when there is one, else the
  // child's, in one read once the family lookup has answered. The phone keeps its budget and reads none.
  const historyBy = !payer || (payer.kind === 'student' && family.isLoading) ? null : familyId ? { familyId } : firstStudent ? { studentId: firstStudent } : null
  const history = usePayerPayments(schoolId, historyBy, { enabled: !phone })

  const record = useRecordManualPayment(schoolId)
  const held = useHeldPayments(schoolId)
  const students = people.map((p) => p.studentId)
  // This payer's money may already be recorded: it is settled before more is taken.
  const waiting = !!payer && heldFor(held, students).length > 0
  const [busy, setBusy] = useState(false)
  // Requests this form is still waiting on: not yet a payment with no answer.
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set())
  const online = useOnlineStatus()
  const [result, setResult] = useState<PayResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The server said counter discounts are off for this school: hide the control.
  const [discountsDisabled, setDiscountsDisabled] = useState(false)
  const referenceMissing = referenceRequired(method) && !reference.trim()
  const blocked = !online
    ? t('heldPayment.offline')
    : !payer
      ? t('takePayment.blocked.who')
      : waiting
        ? t('heldPayment.blocked')
      : loading
        ? t('takePayment.blocked.loading')
        : included.size === 0
          ? t('takePayment.blocked.rows')
          : discountIssues.length > 0
            ? t('takePayment.blocked.discount')
          : amount <= 0
            ? t('takePayment.blocked.amount')
            : allocation.overpaid
              ? t('takePayment.blocked.overpaid', { method: manualMethodWord(t, method) })
              : referenceMissing
                ? t(method === 'cheque' ? 'takePayment.blocked.cheque' : 'takePayment.blocked.reference')
                : isFuturePaidDate(paidDate, today) || !paidDate
                  ? t('takePayment.blocked.date')
                  : null

  const submit = async () => {
    if (blocked || busy) return
    setBusy(true)
    setError(null)
    const requests = requestsFor(lines, allocation.paying, active, multiLeg)
    const recorded: Payment[] = []
    let failed: PayResult['failed']
    for (const [i, req] of requests.entries()) {
      const dto: RecordManualPaymentDto = {
        ...req,
        gateway: method,
        ...(reference.trim() ? { referenceNumber: reference.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        paidDate,
        ...(familyId && 'applications' in req && people.length > 1 ? { familyId } : {}),
      }
      const key = crypto.randomUUID()
      if (!navigator.onLine) {
        failed = { message: t('heldPayment.offline'), left: requests.length - i }
        break
      }
      // Held before it goes out: the page may be left while it is in flight.
      setSending((keys) => new Set([...keys, key]))
      holdPayment(schoolId, { dto, key, from: 'counter', students })
      try {
        recorded.push(await record.mutateAsync({ ...dto, idempotencyKey: key }))
        releasePayment(schoolId, key)
      } catch (err) {
        if (mayHaveRecorded(err, false)) {
          failed = { message: t('recordPayment.drawer.mayBeRecorded'), left: requests.length - i, unsure: true }
          break
        }
        releasePayment(schoolId, key)
        const refusal = discountRefusal(err, lines, t, money)
        if (refusal?.disabled) setDiscountsDisabled(true)
        failed = { message: refusal?.message ?? paidDateRefusal(err, t) ?? financeErrorMessage(err, t) ?? t('takePayment.failed'), left: requests.length - i }
        break
      }
    }
    setBusy(false)
    setSending(new Set())
    // What is owed may have changed under us (another payment landed): reload it.
    if (failed) for (const q of payables) void q.refetch()
    // Nothing recorded: the form stays as it is. A refusal says why; a lost answer shows in the held notice.
    if (recorded.length === 0 && failed) setError(failed.unsure ? null : failed.message)
    else setResult({ recorded, failed })
  }

  const reset = () => {
    setTokens([])
    setLeft(new Set())
    setChosen(null)
    setDiscounts(new Map())
    setReceivedText('')
    setMethod('cash')
    setReference('')
    setPaidDate(today)
    setNotes('')
    setResult(null)
    setError(null)
    fromInvoice.current = false
  }

  return {
    today,
    tokens,
    setTokens: (next: WhoToken[]) => {
      fromInvoice.current = false
      setLeft(new Set())
      setTokens(next)
    },
    payer,
    familyInfo,
    people,
    children,
    left,
    toggleChild: (id: string) => setLeft((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id]))),
    lines,
    included,
    setIncluded: (next: Set<string>) => setChosen(next),
    discounts,
    setDiscount: (invoiceId: string, d: InvoiceDiscount | null) =>
      setDiscounts((prev) => {
        const next = new Map(prev)
        if (d) next.set(invoiceId, d)
        else next.delete(invoiceId)
        return next
      }),
    discountIssues,
    discountsDisabled,
    loading,
    failedToLoad,
    received,
    setReceived: (v: string) => setReceivedText((prev) => sanitizeAmountInput(v, prev)),
    setAmount: (n: number) => setReceivedText(n > 0 ? String(n) : ''),
    method,
    methods,
    setMethod,
    reference,
    setReference,
    paidDate,
    setPaidDate,
    notes,
    setNotes,
    amount,
    allocation,
    plan,
    presets: presets(lines, included, children.filter((c) => !left.has(c.studentId))),
    todayTotals: {
      received: todaySummary.data ? receivedOf(todaySummary.data) : undefined,
      truncated: !!todaySummary.data?.truncated,
      failed: todaySummary.isError,
      retry: () => void todaySummary.refetch(),
    },
    paidTodayOnAccount,
    payerAccount,
    history: {
      payments: history.data,
      loading: !phone && !!historyBy && history.isLoading,
      failed: history.isError,
      retry: () => void history.refetch(),
      family: !!historyBy && 'familyId' in historyBy,
    },
    blocked,
    busy,
    sending,
    submit,
    result,
    error,
    reset,
  }
}
