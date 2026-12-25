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
import { useFinanceFlag, usePersonas } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import {
  useCounterMethods,
  usePayerPayments,
  useRecordManualPayment,
  useFamiliesMembers,
  useStudent,
  useStudentFamily,
  useStudentsPayables,
} from '@edforge/finance-services'
import type { Invoice, Payment, RecordManualPaymentDto } from '@edforge/types'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useSchoolArchetype } from '../../hooks/useSchoolArchetype'
import { keepsIdempotencyKey } from '../../lib/api-validation-errors'
import { financeErrorMessage, paidDateRefusal } from '../../lib/finance-error-messages'
import { manualMethodsFor, referenceRequired, spreadOldestFirst, type ManualMethod } from '../../lib/finance'
import { counterSums, readAmount, type CounterMethod } from '../../lib/money/counter'
import { extraMoneyChoices, isFinancePersona, moneyRight, type ExtraMoneyChoice } from '../../lib/money/rights'
import { owedLines, requestsFor, type Child } from '../../components/billing/take-payment/pay-model'
import { roundMoney } from '../../utils/amount'
import { justPaid, tickedByDefault, type TickedLine } from './model'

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
const RULE_METHOD: Partial<Record<ManualMethod, CounterMethod>> = {
  cash: 'cash',
  cheque: 'check',
  bank_transfer: 'bank-transfer',
}

export function useCounter(schoolId: string, search: CounterSearch) {
  const { t } = useTranslation('payments')
  const today = useSchoolToday()
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const allowed = moneyRight(personas, 'take-payment') === 'do'
  const multiLeg = useFinanceFlag('finS5Contracts')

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
  const payables = useStudentsPayables(schoolId, people)

  const stamp = payables.map((q) => q.dataUpdatedAt).join(',')
  const lines = useMemo<Array<TickedLine & { title: string; studentName: string }>>(() => {
    const children: Child[] = people.map((id, i) => {
      const invoices = (payables[i]?.data?.openInvoices ?? []) as Invoice[]
      return {
        studentId: id,
        name: siblings.find((s) => s.studentId === id)?.studentName ?? invoices[0]?.studentName ?? '',
        invoices,
        openingBalance: payables[i]?.data?.previousBalanceRemaining ?? 0,
      }
    })
    const describe = (inv: Invoice) => inv.lineItems?.[0]?.description ?? inv.invoiceNumber
    return owedLines(children, new Set(), today, describe).map((l) => ({
      ...l,
      sibling: l.studentId !== studentId,
      ticked: tickedByDefault(l, studentId ?? ''),
      title: l.fee,
      studentName: children.find((c) => c.studentId === l.studentId)?.name ?? '',
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payables changes with `stamp`
  }, [studentId, stamp, today, siblings.length])

  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null)
  // A link to one bill opens with only that bill ticked.
  const ticked = useMemo(() => {
    if (chosen) return chosen
    if (search.invoiceId && lines.some((l) => l.key === search.invoiceId)) return new Set([search.invoiceId])
    return new Set(lines.filter((l) => l.ticked).map((l) => l.key))
  }, [chosen, lines, search.invoiceId])
  const tickedLines = lines.filter((l) => ticked.has(l.key))
  const tickedTotal = roundMoney(tickedLines.reduce((n, l) => n + l.owed, 0))

  const counterMethods = useCounterMethods(studentId ? schoolId : null)
  const archetype = useSchoolArchetype()
  const methods = manualMethodsFor(archetype).filter((m) => {
    const set = counterMethods.data
    return !set?.switchOn || !(m in set.methods) || set.methods[m as keyof typeof set.methods]
  })
  const [chosenMethod, setMethodState] = useState<ManualMethod>('cash')
  const method: ManualMethod = methods.includes(chosenMethod) ? chosenMethod : (methods[0] ?? 'cash')
  const ruleMethod: CounterMethod = RULE_METHOD[method] ?? 'bank-transfer'

  const [amountText, setAmountText] = useState<string | null>(search.amount ?? null)
  const [givenText, setGivenText] = useState<string | null>(null)
  const [placed, setPlaced] = useState<ExtraMoneyChoice | null>(null)
  const [reference, setReference] = useState('')

  const sums = counterSums({ ticked: tickedTotal, amountText, method: ruleMethod, givenText, placed })
  const extraChoices = tickedTotal > 0 && ruleMethod === 'cash' ? extraMoneyChoices(personas, true).filter((c) => c === 'change') : []

  const history = usePayerPayments(schoolId, family.data?.family ? { familyId: family.data.family.id } : studentId ? { studentId } : null, {
    enabled: !!studentId && !family.isLoading,
  })
  const recent = justPaid(history.data ?? [], new Set(tickedLines.map((l) => l.invoiceId ?? '')), Date.now())

  const record = useRecordManualPayment(schoolId)
  const keys = useRef(new Map<string, string>())
  const [state, setState] = useState<TakeState>('idle')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [notRecorded, setNotRecorded] = useState(false)
  const [partRecorded, setPartRecorded] = useState(0)
  const [taken, setTaken] = useState<Payment[] | null>(null)
  /** What was on screen when the money was taken: the paid view must not move when the bills re-read. */
  const [settled, setSettled] = useState<{ lines: typeof lines; sums: typeof sums; method: ManualMethod } | null>(null)
  const sentAt = useRef(0)

  const loading = !!studentId && (family.isLoading || payables.some((q) => q.isLoading))
  const failedToLoad = !!studentId && (family.isError || payables.some((q) => q.isError))
  const referenceMissing = referenceRequired(method) && !reference.trim()
  const hold =
    sums.hold === 'place-extra' && extraChoices.length === 0
      ? 'nothing-over'
      : (sums.hold ?? (referenceMissing ? 'reference' : null))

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
    const paying = spreadOldestFirst(
      tickedLines.map((l) => ({ key: l.key, owed: l.owed, dueDate: l.dueDate, order: l.invoiceNumber ?? '' })),
      sums.taken,
    )
    const requests = requestsFor(lines, paying, new Map(), multiLeg)
    const recorded: Payment[] = []
    for (const req of requests) {
      const dto: RecordManualPaymentDto = {
        ...req,
        gateway: method,
        paidDate: today,
        ...(reference.trim() ? { referenceNumber: reference.trim() } : {}),
        ...(family.data?.family && 'applications' in req && people.length > 1 ? { familyId: family.data.family.id } : {}),
      }
      const signature = JSON.stringify(dto)
      if (!keys.current.has(signature)) keys.current.set(signature, crypto.randomUUID())
      try {
        recorded.push(await record.mutateAsync({ ...dto, idempotencyKey: keys.current.get(signature)! }))
      } catch (err) {
        // The key stays while the answer is unknown, so trying again can't record the money twice.
        if (keepsIdempotencyKey(err)) {
          setState('unsure')
          return
        }
        if (!keepsIdempotencyKey(err)) keys.current.delete(signature)
        setRefusal(paidDateRefusal(err, t) ?? financeErrorMessage(err, t) ?? t('takePayment.failed'))
        reread()
        break
      }
    }
    setState('idle')
    if (recorded.length) {
      setSettled({ lines: tickedLines, sums, method })
      setTaken(recorded)
    }
  }

  /** After a dropped connection: read the payments again and look for this one. */
  const check = async () => {
    setState('checking')
    const answer = await history.refetch()
    if (answer.isError) {
      setState('unsure')
      return
    }
    const found = (answer.data ?? []).filter(
      (p) => p.status === 'completed' && p.gateway === method && Date.parse(p.createdAt) >= sentAt.current - 60_000 && p.amount <= sums.taken,
    )
    const total = roundMoney(found.reduce((n, p) => n + p.amount, 0))
    setState('idle')
    if (total === sums.taken) {
      setSettled({ lines: tickedLines, sums, method })
      setTaken(found)
    } else {
      if (total > 0) {
        // Part of it landed: the form is worked out again from what is still owed.
        setChosen(null)
        setAmountText(null)
        setGivenText(null)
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
    setRefusal(null)
    setNotRecorded(false)
    setPartRecorded(0)
    setState('idle')
    setTaken(null)
    setSettled(null)
    keys.current.clear()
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
    family: family.data?.family ?? null,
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
    setMethod: (next: ManualMethod) => {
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
    sums,
    hold,
    recent,
    state,
    refusal,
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
