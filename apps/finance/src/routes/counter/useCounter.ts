/**
 * The counter's one task: who is paying, what they owe, the money in front of
 * the cashier and what happened when it was taken. Amounts follow
 * `lib/money/counter`; what may be done follows `lib/money/rights`.
 *
 * The server keeps nothing over the bills (`PAYMENT_EXCEEDS_ALLOCATABLE`), so
 * the only place for extra money is change from cash. Credit and a refund of
 * the extra are not offered until it can hold them.
 */
import { useMemo, useRef, useState } from 'react'
import { useDrawerDay } from './useDrawerDay'
import { useFinanceFlag, useIsConcessionApprover, usePersonas } from '@edforge/abac'
import { useOnlineStatus } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useCounterMethods,
  usePayerPayments,
  useRecordManualPayment,
  useFamiliesMembers,
  useStudent,
  useStudentFamily,
  useStudentsPayables,
  useFinanceSwitches,
} from '@edforge/finance-services'
import type { Invoice, Payment, RecordManualPaymentDto } from '@edforge/types'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useSchoolArchetype } from '../../hooks/useSchoolArchetype'
import { heldPayments, holdPayment, mayHaveRecorded, releasePayment, useHeldPayments } from '../../lib/held-payment'
import { heldFor } from '../../components/shared/HeldPaymentNotice'
import { financeErrorMessage, paidDateRefusal } from '../../lib/finance-error-messages'
import { billedFor } from '../../lib/billed-for'
import { manualMethodsFor, referenceRequired, spreadOldestFirst, wireMethod, type CounterChoice } from '../../lib/finance'
import { counterSums, readAmount, type CounterMethod } from '../../lib/money/counter'
import { extraMoneyChoices, isFinancePersona, moneyRight, type ExtraMoneyChoice } from '../../lib/money/rights'
import { owedLines, paidByLine, requestsFor, type Child } from '../../components/billing/take-payment/pay-model'
import { discountProblem, discountRefusal, withDiscounts, type InvoiceDiscount } from '../../components/billing/take-payment/counter-discount'
import { roundMoney } from '../../utils/amount'
import { justPaid, tickedByDefault, type TickedLine } from './model'
import { useCounterWords } from './words'

export interface CounterSearch {
  studentId?: string
  familyId?: string
  invoiceId?: string
  amount?: string
}

type CounterStep = 'find' | 'pay' | 'paid'

/** What became of a Take: nothing yet, on its way, unknown (the connection dropped), or refused. */
export type TakeState = 'idle' | 'busy' | 'unsure' | 'checking'

/** The counter's words for a method, as the money rule names them. */
const RULE_METHOD: Partial<Record<CounterChoice, CounterMethod>> = {
  cash: 'cash',
  cheque: 'check',
  bank_transfer: 'bank-transfer',
}

export function useCounter(schoolId: string, search: CounterSearch) {
  const { t, i18n } = useTranslation('payments')
  const today = useSchoolToday()
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const allowed = moneyRight(personas, 'take-payment') === 'do'
  // An accountant closes a drawer of their own; the admin and principal do not keep one.
  const ownsDrawer = personas.includes('accountant') && !personas.includes('admin') && !personas.includes('principal')
  const multiLeg = useFinanceFlag('finS5Contracts')
  const approver = useIsConcessionApprover(schoolId)
  const { money } = useCounterWords()

  const [studentId, setStudentId] = useState<string | null>(search.studentId ?? null)
  // A link to a family opens on its first child; the others come with them.
  const members = useFamiliesMembers(schoolId, !search.studentId && search.familyId ? [search.familyId] : [])
  const firstOfFamily = members[0]?.data?.[0]?.studentId
  const [left, setLeft] = useState(false)
  if (firstOfFamily && !studentId && !left) setStudentId(firstOfFamily)
  const student = useStudent(schoolId, studentId ?? '', { enabled: !!studentId })
  const family = useStudentFamily(schoolId, studentId)
  const siblings = family.data?.siblings.filter((s) => s.studentId !== studentId) ?? []
  const people = studentId ? [studentId, ...siblings.map((s) => s.studentId)] : []
  const familyRecord = family.data?.family ?? null
  const payables = useStudentsPayables(schoolId, people)

  const stamp = payables.map((q) => q.dataUpdatedAt).join(',')
  const owed = useMemo<Array<TickedLine & { title: string; studentName: string }>>(() => {
    const children: Child[] = people.map((id, i) => {
      const invoices = (payables[i]?.data?.openInvoices ?? []) as Invoice[]
      return {
        studentId: id,
        name: siblings.find((s) => s.studentId === id)?.studentName ?? invoices[0]?.studentName ?? '',
        invoices,
        openingBalance: payables[i]?.data?.previousBalanceRemaining ?? 0,
      }
    })
    const describe = (inv: Invoice) => billedFor((inv.lineItems ?? []).map((l) => l.description), i18n.language) || inv.invoiceNumber
    return owedLines(children, new Set(), today, describe).map((l) => ({
      ...l,
      sibling: l.studentId !== studentId,
      ticked: tickedByDefault(l, studentId ?? ''),
      title: l.fee,
      studentName: children.find((c) => c.studentId === l.studentId)?.name ?? '',
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payables changes with `stamp`
  }, [studentId, stamp, today, siblings.length, i18n.language])

  const [discounts, setDiscounts] = useState<Map<string, InvoiceDiscount>>(new Map())
  // The server said counter discounts are off for this school: the control goes.
  const [discountsOff, setDiscountsOff] = useState(false)
  const canDiscount = approver && !discountsOff

  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null)
  // A link to one bill opens with only that bill ticked.
  const ticked = useMemo(() => {
    if (chosen) return chosen
    if (search.invoiceId && owed.some((l) => l.key === search.invoiceId)) return new Set([search.invoiceId])
    return new Set(owed.filter((l) => l.ticked).map((l) => l.key))
  }, [chosen, owed, search.invoiceId])
  // Only a ticked bill's discount counts; one the bill can't take is not shown off the totals.
  const given = owed.flatMap((l) => {
    const d = l.invoiceId && ticked.has(l.key) && canDiscount ? discounts.get(l.invoiceId) : undefined
    return d ? [{ id: l.invoiceId!, d, problem: discountProblem(l.owed, l.items ?? [], d) }] : []
  })
  const active = new Map(given.filter((g) => !g.problem || g.problem.kind === 'reason').map((g) => [g.id, g.d]))
  const net = new Map(withDiscounts(owed, active).map((l) => [l.key, l]))
  const lines = owed.map((l) => ({ ...l, ...net.get(l.key) }))
  const tickedLines = lines.filter((l) => ticked.has(l.key))
  const tickedTotal = roundMoney(tickedLines.reduce((n, l) => n + l.owed, 0))

  const counterMethods = useCounterMethods(studentId ? schoolId : null)
  const archetype = useSchoolArchetype()
  const takesCards = useFinanceSwitches(schoolId).data?.finCounterCard === true
  const methods = manualMethodsFor(archetype, takesCards)
    .filter((m) => {
      const set = counterMethods.data
      return !set?.switchOn || !(m in set.methods) || set.methods[m as keyof typeof set.methods]
    })
    .flatMap((m): CounterChoice[] => (m === 'card' ? [m, 'phone_wallet'] : [m]))
  const [chosenMethod, setMethodState] = useState<CounterChoice>('cash')
  const method: CounterChoice = methods.includes(chosenMethod) ? chosenMethod : (methods[0] ?? 'cash')
  const ruleMethod: CounterMethod = RULE_METHOD[method] ?? 'bank-transfer'

  const [amountText, setAmountText] = useState<string | null>(search.amount ?? null)
  const [givenText, setGivenText] = useState<string | null>(null)
  const [placed, setPlaced] = useState<ExtraMoneyChoice | null>(null)
  const [reference, setReference] = useState('')
  /** Null is today; an office records yesterday's deposit with its own date. */
  const [paidDate, setPaidDate] = useState<string | null>(null)
  const date = paidDate ?? today
  const [notes, setNotes] = useState('')

  const counted = counterSums({ ticked: tickedTotal, amountText, method: ruleMethod, givenText, placed })
  // The server refuses a day before the student's account starts.
  const accountStart = people
    .flatMap((id, i) => {
      const start = payables[i]?.data?.account?.openingBalanceAsOf?.slice(0, 10)
      return start && tickedLines.some((l) => l.studentId === id) ? [{ studentId: id, start }] : []
    })
    .sort((a, b) => b.start.localeCompare(a.start))[0]
  const dateProblem: 'future' | 'early' | 'missing' | null = !date ? 'missing' : date > today ? 'future' : accountStart && date < accountStart.start ? 'early' : null
  const drawer = useDrawerDay(schoolId, today, { enabled: !!studentId })
  // The school's cash is not an accountant's drawer, so it is not shown as theirs.
  const cashInDrawer = ownsDrawer ? undefined : drawer.day?.cash
  // The server counts a drawer by the day paid, so cash taken for an earlier day leaves today's drawer as it was.
  const sums = date < today ? { ...counted, drawerCash: 0 } : counted
  const extraChoices = tickedTotal > 0 && ruleMethod === 'cash' ? extraMoneyChoices(personas, true).filter((c) => c === 'change') : []

  const history = usePayerPayments(schoolId, family.data?.family ? { familyId: family.data.family.id } : studentId ? { studentId } : null, {
    enabled: !!studentId && !family.isLoading,
  })
  /** What each ticked bill gets of the money as it stands, oldest first. */
  const preview = spreadOldestFirst(
    tickedLines.map((l) => ({ key: l.key, owed: l.owed, dueDate: l.dueDate, order: l.invoiceNumber ?? '' })),
    sums.taken,
  )
  const recent = justPaid(history.data ?? [], new Set(tickedLines.map((l) => l.invoiceId ?? '')), Date.now())

  const record = useRecordManualPayment(schoolId)
  /** Keys this screen has sent: its own unanswered payment is checked here, not in the held notice. */
  const sent = useRef(new Set<string>())
  const held = useHeldPayments(schoolId)
  const [state, setState] = useState<TakeState>('idle')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [notRecorded, setNotRecorded] = useState(false)
  const [partRecorded, setPartRecorded] = useState(0)
  const [taken, setTaken] = useState<Payment[] | null>(null)
  /** What was on screen when the money was taken: the paid view must not move when the bills re-read. */
  const [settled, setSettled] = useState<{ lines: typeof lines; sums: typeof sums; method: CounterChoice; date: string; paid: ReadonlyMap<string, number>; notRecorded: number; cashBefore?: number } | null>(null)
  const sentAt = useRef(0)

  const online = useOnlineStatus()
  const loading = !!studentId && (family.isLoading || payables.some((q) => q.isLoading))
  // Offline, a first read waits instead of failing: without this an unread bill reads as nothing owed.
  const unread = (q: { data?: unknown; fetchStatus?: string }) => q.data === undefined && q.fetchStatus === 'paused'
  const failedToLoad = !!studentId && (family.isError || unread(family) || payables.some((q) => q.isError || unread(q)))
  /** When the oldest bills on the screen were read. */
  const readAt = Math.min(...payables.map((q) => q.dataUpdatedAt).filter(Boolean))
  const referenceMissing = referenceRequired(method) && !reference.trim()
  // Nothing is kept to send later: with no connection, Take is off.
  // Money from before may already be recorded for this payer: it is settled first.
  const waiting = !!studentId && heldFor(held, people).some((h) => !sent.current.has(h.key))
  const hold = !online
    ? 'offline'
    : waiting
    ? 'held'
    : given.some((g) => g.problem)
    ? 'discount'
    : sums.hold === 'place-extra' && extraChoices.length === 0
      ? 'nothing-over'
      : (sums.hold ?? (referenceMissing ? 'reference' : dateProblem ? 'date' : null))

  const reread = () => {
    void family.refetch()
    for (const q of payables) void q.refetch()
  }

  const take = async () => {
    if (hold || loading || failedToLoad || state === 'busy' || !allowed) return
    setState('busy')
    setRefusal(null)
    setNotRecorded(false)
    setPartRecorded(0)
    sentAt.current = Date.now()
    const requests = requestsFor(lines, preview, active, multiLeg)
    const recorded: Payment[] = []
    const dtos = requests.map((req): RecordManualPaymentDto => ({
      ...req,
      ...wireMethod(method),
      paidDate: date,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(reference.trim() ? { referenceNumber: reference.trim() } : {}),
      ...(family.data?.family && 'applications' in req && people.length > 1 ? { familyId: family.data.family.id } : {}),
    }))
    // A check found an earlier try was not recorded and this is a different request: that one is over.
    if (notRecorded) {
      const next = new Set(dtos.map((dto) => JSON.stringify(dto)))
      for (const h of heldPayments(schoolId)) if (sent.current.has(h.key) && !next.has(JSON.stringify(h.dto))) releasePayment(schoolId, h.key)
    }
    for (const dto of dtos) {
      const signature = JSON.stringify(dto)
      // The same request again goes under the same key, so it can't be recorded twice.
      const earlier = heldPayments(schoolId).find((h) => JSON.stringify(h.dto) === signature)?.key
      const key = earlier ?? crypto.randomUUID()
      // The connection went between two requests: the rest is not sent, so it is not in doubt.
      if (!navigator.onLine) {
        setRefusal(t('heldPayment.offline'))
        reread()
        break
      }
      sent.current.add(key)
      // Held before it goes out: the page may be left while it is in flight.
      holdPayment(schoolId, { dto, key, from: 'counter', students: people })
      try {
        recorded.push(await record.mutateAsync({ ...dto, idempotencyKey: key }))
        releasePayment(schoolId, key)
      } catch (err) {
        if (mayHaveRecorded(err, earlier !== undefined)) {
          setState('unsure')
          return
        }
        releasePayment(schoolId, key)
        const refused = discountRefusal(err, lines, t, money)
        if (refused?.disabled) setDiscountsOff(true)
        setRefusal(refused?.message ?? paidDateRefusal(err, t) ?? financeErrorMessage(err, t) ?? t('takePayment.failed'))
        reread()
        break
      }
    }
    setState('idle')
    if (recorded.length) {
      // The paper and the drawer say only what was recorded: a later request may have been refused.
      const done = paidByLine(requests.slice(0, recorded.length))
      const got = roundMoney([...done.values()].reduce((n, a) => n + a, 0))
      const missed = roundMoney(sums.taken - got)
      setSettled({
        lines: tickedLines,
        sums: { ...sums, taken: got, left: roundMoney(sums.left + missed), drawerCash: sums.drawerCash > 0 ? got : 0 },
        method,
        date,
        paid: done,
        notRecorded: missed,
        cashBefore: cashInDrawer,
      })
      setTaken(recorded)
    }
  }

  /** After a dropped connection: read the payments again and look for this one. */
  const check = async () => {
    if (!online) return
    setState('checking')
    const answer = await history.refetch()
    if (answer.isError) {
      setState('unsure')
      return
    }
    const wire = wireMethod(method)
    const found = (answer.data ?? []).filter(
      (p) => p.status === 'completed' && p.gateway === wire.gateway && ((p as { paidWith?: string }).paidWith ?? wire.paidWith) === wire.paidWith && Date.parse(p.createdAt) >= sentAt.current - 60_000 && p.amount <= sums.taken,
    )
    const total = roundMoney(found.reduce((n, p) => n + p.amount, 0))
    setState('idle')
    // Found, in whole or part: this screen's unanswered request is settled.
    if (total > 0) for (const key of sent.current) releasePayment(schoolId, key)
    if (total === sums.taken) {
      setSettled({ lines: tickedLines, sums, method, date, paid: preview, notRecorded: 0 })
      setTaken(found)
    } else {
      if (total > 0) {
        // Part of it landed: the form is worked out again from what is still owed.
        setChosen(null)
        setAmountText(null)
        setGivenText(null)
        setDiscounts(new Map())
        setPartRecorded(total)
      } else setNotRecorded(true)
      reread()
    }
  }

  const clearForm = () => {
    setChosen(null)
    setAmountText(null)
    setGivenText(null)
    setPlaced(null)
    setReference('')
    setPaidDate(null)
    setNotes('')
    setDiscounts(new Map())
    setRefusal(null)
    setNotRecorded(false)
    setPartRecorded(0)
    setState('idle')
    setTaken(null)
    setSettled(null)
    sent.current.clear()
  }

  const step: CounterStep = taken ? 'paid' : studentId ? 'pay' : 'find'

  return {
    today,
    allowed,
    step,
    studentId,
    pick: (id: string | null) => {
      clearForm()
      setLeft(true)
      setStudentId(id)
    },
    student: student.data,
    family: familyRecord,
    ownsDrawer,
    cashInDrawer,
    dateProblem,
    accountStart,
    siblings,
    lines,
    ticked,
    toggle: (key: string) => {
      const next = new Set(ticked)
      if (!next.delete(key)) next.add(key)
      setChosen(next)
      setPlaced(null)
    },
    loading,
    failedToLoad,
    reread,
    methods,
    method,
    setMethod: (next: CounterChoice) => {
      setMethodState(next)
      setPlaced((p) => (p === 'credit' ? p : null))
    },
    amountText,
    setAmountText: (text: string) => {
      setAmountText(text)
      setPlaced(null)
    },
    amountIsUnreadable: amountText != null && readAmount(amountText) == null,
    givenText,
    setGivenText,
    placed,
    setPlaced,
    extraChoices,
    reference,
    setReference,
    paidDate: date,
    setPaidDate,
    notes,
    setNotes,
    canDiscount,
    discounts,
    setDiscount: (invoiceId: string, d: InvoiceDiscount | null) => {
      const next = new Map(discounts)
      if (d) next.set(invoiceId, d)
      else next.delete(invoiceId)
      setDiscounts(next)
      setPlaced(null)
    },
    sums,
    preview,
    hold,
    readAt: Number.isFinite(readAt) ? readAt : undefined,
    recent,
    state,
    refusal,
    students: people,
    sent: sent.current,
    notRecorded,
    partRecorded,
    take,
    check,
    taken,
    settled,
    next: () => {
      clearForm()
      setLeft(true)
      setStudentId(null)
    },
  }
}

export type Counter = ReturnType<typeof useCounter>
