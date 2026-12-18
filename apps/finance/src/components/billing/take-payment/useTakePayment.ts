/**
 * Everything Take a payment reads and decides: who pays (a child, their
 * brothers and sisters, a family), what each child owes, the money typed,
 * how it spreads oldest first, and recording it in as many requests as the
 * receipt plan needs, each with its own idempotency key kept on retry.
 * Offline, a cash or cheque payment is kept on this device and sent when the
 * connection comes back (F-5b).
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useFinanceFlag } from '@edforge/abac'
import { useOnlineStatus } from '@edforge/ui'
import { schoolDayOf } from '@edforge/date-utils'
import { useCurrency } from '@edforge/types/use-currency'
import {
  useFamiliesMembers,
  useFamily,
  useFamilyOpenInvoices,
  useFeeStructures,
  useInvoice,
  usePayerPayments,
  useRecordManualPayment,
  useStudentFamily,
  useStudentsPayables,
} from '@edforge/finance-services'
import { type FeeFrequency, type Invoice, type Payment, type RecordManualPaymentDto } from '@edforge/types'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { manualMethodsFor, manualMethodWord, paymentMethod, referenceRequired, type ManualMethod, type WhoToken } from '../../../lib/finance'
import { useSchoolArchetype } from '../../../hooks/useSchoolArchetype'
import { keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import { financeErrorMessage, paidDateRefusal } from '../../../lib/finance-error-messages'
import { parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { isFuturePaidDate } from '../../../utils/school-date'
import { recentPayment } from './counter-desk'
import { allocate, defaultIncluded, owedLines, presets, receiptPlan, requestsFor, type Child } from './pay-model'
import { discountProblem, discountRefusal, withDiscounts, type InvoiceDiscount } from './counter-discount'
import { isQueueable, queuePayment } from './offline-payments'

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
  failed?: { message: string; left: number }
  /** Taken offline: kept on this device and sent when back online (F-5b). No receipt number until then. */
  queued?: { ids: string[]; amount: number }
}

/**
 * Inside the request budget on every size (spec §5.2, P6): the school's families
 * are never drained, a picked family is read alone, "already paid today" reads
 * the payer's account, and the ten-minute warning reads the payer's last 3
 * payments from one filtered read, never the school's list.
 */
export function useTakePayment(schoolId: string, search: PaySearch) {
  const carried = useCarriedName()
  const { t, i18n } = useTranslation('payments')
  const { formatWhole } = useCurrency(useFinanceSettings(), { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()

  const linked = useInvoice(schoolId, search.invoiceId ?? '')
  const [tokens, setTokens] = useState<WhoToken[]>(() =>
    search.familyId
      ? [{ kind: 'family', familyId: search.familyId, name: carried ?? '' }]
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
  const firstStudent = payer?.kind === 'student' ? payer.studentId : null
  const family = useStudentFamily(schoolId, firstStudent)
  const familyId = payer?.kind === 'family' ? payer.familyId : (family.data?.family?.id ?? null)
  // A picked family: its name from the token, its guardian from the one family read.
  const pickedFamily = useFamily(schoolId, payer?.kind === 'family' ? payer.familyId : null)
  const familyInfo = payer?.kind === 'family' ? { name: payer.name || pickedFamily.data?.name || '', primaryContact: pickedFamily.data?.primaryContact } : (family.data?.family ?? null)
  const members = useFamiliesMembers(schoolId, payer?.kind === 'family' ? [payer.familyId] : [])
  // A student's brothers and sisters are offered unticked ("Also in this family"); a ticked bill brings its student in.
  const familyOpen = useFamilyOpenInvoices(schoolId, payer?.kind === 'student' ? familyId : null)
  const [siblingPicks, setSiblingPicks] = useState<Set<string>>(new Set())
  const siblingBills = useMemo(() => {
    const own = new Set(tokens.filter((tk) => tk.kind === 'student').map((tk) => (tk as { studentId: string }).studentId))
    return (familyOpen.data?.openInvoices ?? []).filter((inv) => !own.has(inv.studentId) && inv.amountDue > 0)
  }, [familyOpen.data, tokens])
  const pickedSiblings = useMemo(() => new Set(siblingBills.filter((b) => siblingPicks.has(b.invoiceId)).map((b) => b.studentId)), [siblingBills, siblingPicks])

  const people = useMemo(() => {
    const list = new Map<string, { studentId: string; name: string; grade?: string }>()
    if (payer?.kind === 'student') list.set(payer.studentId, { studentId: payer.studentId, name: payer.name, grade: payer.grade })
    for (const s of family.data?.siblings ?? []) if (pickedSiblings.has(s.studentId) && !list.has(s.studentId)) list.set(s.studentId, { studentId: s.studentId, name: s.studentName, grade: s.gradeLevel })
    for (const b of siblingBills) if (pickedSiblings.has(b.studentId) && !list.has(b.studentId)) list.set(b.studentId, { studentId: b.studentId, name: b.studentName, grade: b.gradeLevel })
    for (const m of members[0]?.data ?? []) if (!list.has(m.studentId)) list.set(m.studentId, { studentId: m.studentId, name: m.studentName })
    for (const tk of tokens.slice(1)) if (tk.kind === 'student' && !list.has(tk.studentId)) list.set(tk.studentId, { studentId: tk.studentId, name: tk.name, grade: tk.grade })
    return [...list.values()]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- members is a new array each render
  }, [tokens, family.data, members[0]?.data, pickedSiblings, siblingBills])

  const [left, setLeft] = useState<Set<string>>(new Set())
  const payables = useStudentsPayables(schoolId, people.map((p) => p.studentId))
  // Read once someone is picked: the workspace before that needs no fees (request budget at real scale).
  const feesQuery = useFeeStructures(payer ? schoolId : '')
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
  const loading = !!payer && (payables.some((q) => q.isLoading) || family.isLoading || feesQuery.isLoading)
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
    return defaultIncluded(owed.filter((l) => !pickedSiblings.has(l.studentId) || siblingPicks.has(l.key)))
  }, [chosen, owed, search.invoiceId, pickedSiblings, siblingPicks])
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
  // Amount received fills itself with what the ticked rows owe until the money is typed.
  const ownedTicked = roundMoney(lines.filter((l) => included.has(l.key)).reduce((n, l) => n + l.owed, 0))
  const amount = received === '' ? ownedTicked : parseAmountInput(received)
  const allocation = allocate(lines, included, amount, paymentMethod(method))
  const plan = receiptPlan(lines, allocation.paying, multiLeg)

  // "Already paid today", on both counters (S3-11, W2-D1): the payer's account, from the read that
  // brings what they owe, carries the day of its last payment; no payment list is read.
  const payerAccount = payables[people.findIndex((p) => p.studentId === firstStudent)]?.data?.account ?? undefined
  const paidTodayOnAccount = !!payerAccount?.lastPaymentDate && schoolDayOf(payerAccount.lastPaymentDate, timeZone) === today
  // The payer's last payments, for the ten-minute warning: the family's when there is one, else the
  // child's, in one read once the family lookup has answered.
  const historyBy = !payer || (payer.kind === 'student' && family.isLoading) ? null : familyId ? { familyId } : firstStudent ? { studentId: firstStudent } : null
  const history = usePayerPayments(schoolId, historyBy, { limit: 3 })
  const duplicate = recentPayment(history.data, Date.now())
  const contact = familyInfo?.primaryContact

  const record = useRecordManualPayment(schoolId)
  const keys = useRef(new Map<string, string>())
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<PayResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The server said counter discounts are off for this school: hide the control.
  const [discountsDisabled, setDiscountsDisabled] = useState(false)
  const referenceMissing = referenceRequired(method) && !reference.trim()
  const online = useOnlineStatus()
  const blocked =
    !payer
      ? t('takePayment.blocked.who')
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
                  : !online && !isQueueable(method)
                    ? t('takePayment.blocked.offline', { method: manualMethodWord(t, method) })
                    : null

  const submit = async () => {
    if (blocked || busy) return
    setBusy(true)
    setError(null)
    const requests = requestsFor(lines, allocation.paying, active, multiLeg)
    const dtos: RecordManualPaymentDto[] = requests.map((req) => ({
      ...req,
      gateway: method,
      ...(reference.trim() ? { referenceNumber: reference.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      paidDate,
      ...(familyId && 'applications' in req && people.length > 1 ? { familyId } : {}),
    }))
    // No network: each request waits on this device under its own key and sends when back online.
    if (typeof navigator !== 'undefined' && navigator.onLine === false && isQueueable(method)) {
      const takenAt = new Date().toISOString()
      const studentId = firstStudent ?? people[0]?.studentId ?? ''
      const label = children.find((c) => c.studentId === studentId)?.name || people[0]?.name || familyInfo?.name || ''
      const ids = dtos.map((dto) => queuePayment({ schoolId, dto }, { schoolId, studentId, amount: String(dto.amount), method, takenAt }, label))
      setBusy(false)
      setResult({ recorded: [], queued: { ids, amount: roundMoney(dtos.reduce((n, d) => n + d.amount, 0)) } })
      return
    }
    const recorded: Payment[] = []
    let failed: PayResult['failed']
    for (const [i, dto] of dtos.entries()) {
      const signature = JSON.stringify(dto)
      if (!keys.current.has(signature)) keys.current.set(signature, crypto.randomUUID())
      try {
        recorded.push(await record.mutateAsync({ ...dto, idempotencyKey: keys.current.get(signature)! }))
        keys.current.delete(signature)
      } catch (err) {
        if (!keepsIdempotencyKey(err)) keys.current.delete(signature)
        const refusal = discountRefusal(err, lines, t, money)
        if (refusal?.disabled) setDiscountsDisabled(true)
        failed = { message: refusal?.message ?? paidDateRefusal(err, t) ?? financeErrorMessage(err, t) ?? t('takePayment.failed'), left: dtos.length - i }
        break
      }
    }
    setBusy(false)
    // What is owed may have changed under us (another payment landed): reload it.
    if (failed) for (const q of payables) void q.refetch()
    // Nothing recorded: the form stays as it is, with the reason, so Record can be pressed again.
    if (recorded.length === 0 && failed) setError(failed.message)
    else setResult({ recorded, failed })
  }

  const reset = () => {
    setTokens([])
    setSiblingPicks(new Set())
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
      setSiblingPicks(new Set())
      setTokens(next)
    },
    siblingBills,
    siblingPicks,
    toggleSibling: (invoiceId: string) => {
      const on = !siblingPicks.has(invoiceId)
      setSiblingPicks((prev) => (on ? new Set([...prev, invoiceId]) : new Set([...prev].filter((x) => x !== invoiceId))))
      setChosen((prev) => (prev ? (on ? new Set([...prev, invoiceId]) : new Set([...prev].filter((x) => x !== invoiceId))) : prev))
    },
    guardian: contact?.name ? { name: contact.name, phone: contact.phone } : null,
    duplicate,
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
    paidTodayOnAccount,
    payerAccount,
    blocked,
    online,
    busy,
    submit,
    result,
    error,
    reset,
  }
}
