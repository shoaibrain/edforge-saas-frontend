/**
 * Payments (design 2.0.4, finance/payments/payments). Route: /finance/payments.
 *
 * What came in today, and is the drawer right? The day reads as one sentence,
 * the shared table holds the rows, and a row opens its receipt beside it (a
 * phone opens the receipt itself). The accountant opens on what they took
 * today; everyone else opens on refunds and voids. What waits for the
 * principal is a preset, where the principal decides it.
 */
import { useCallback, useContext, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Banknote, Download, RefreshCw, Send, TriangleAlert, WifiOff } from 'lucide-react'
import { ABACContext, useFinanceFlag, usePersonas } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { formatSchoolTime, schoolDayOf } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  DataTable,
  ErrorState,
  FreshLine,
  MobilePageFrame,
  PageActions,
  TableBeside,
  cn,
  focusRing,
  freshTime,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  usePageActions,
  useTableUrlState,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useDownloadReceiptPdf, useFinanceSwitches, useSendPapers, useUserDisplayNames } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { formatPaymentGateway } from '../../../components/billing/invoice-detail/gateway-label'
import { CounterOpen } from '../../../components/billing/payments-list/CounterOpen'
import { PaymentsHead } from '../../../components/billing/payments-list/PaymentsHead'
import { ReceivedLook, ReversedLook, WaitingLook, type LookWords } from '../../../components/billing/payments-list/PaymentLook'
import { paymentsSheet, type RowsShown } from '../../../components/billing/payments-list/payments-sheet'
import { usePaymentsData } from '../../../components/billing/payments-list/usePaymentsData'
import { usePaymentReversals } from '../../../components/billing/payments/usePaymentReversals'
import { useWaitingMoney } from '../../../components/billing/payments/useWaitingMoney'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { usePrincipalName } from '../../../hooks/usePrincipalName'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { NOT_CASH, calendarKind, dayLabel, isVoided, moneyIn, monthKey, monthName, monthOf, monthsPeriod, paidAndTakenBy, parseMonthKey, paymentDay, paymentMoment, takenBack, type PaymentPreset, type PaymentRow, type PaymentsSearch } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { decides, isFinancePersona, moneyRight } from '../../../lib/money/rights'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { paymentStudentLine } from '../../../lib/payment-targets'
import { showErrorToast } from '../../../lib/requestIdToast'
import { useShareReceipt } from '../../../lib/share-receipt'
import { useAppStore } from '../../../stores/app.store'
import { roundMoney } from '../../../utils/amount'

const FACT_LINK = cn('rounded font-semibold tabular-nums text-tint hover:underline', focusRing)
/** The order the band names the other methods in: cards and wallets, then paper. */
const PAPER = ['cheque', 'bank_transfer']
const rowOf = (payment: Payment): PaymentRow => ({ id: payment.id, payment })

export default function PaymentsPage() {
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  return schoolId ? <Payments key={schoolId} schoolId={schoolId} /> : null
}

function Payments({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsPage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const { num } = useLocalNumbers()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const inDock = phone || touch
  const online = useOnlineStatus()

  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const timeZone = useSchoolTimeZone()
  const today = useSchoolToday()
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (Number.isInteger(n) ? formatWhole(n) : format(n)).replace(/^\$\s/, '$')

  const me = useContext(ABACContext)?.user?.id
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const accountant = personas.includes('accountant') && !personas.some((p) => p === 'admin' || p === 'principal')
  const mayMoney = useCanMoney(schoolId)
  const canTake = moneyRight(personas, 'take-payment') === 'do' && mayMoney('take-payment')
  const refundRight = moneyRight(personas, 'refund')
  const rulesOn = useFinanceFlag('finMoneyApprovals')
  const seesWaiting = rulesOn && refundRight !== 'none'
  const wallets = useFinanceFlag('finWalletNames')
  const delivery = useFinanceSwitches(accountant ? schoolId : undefined).data?.finDeliveryStatus === true
  // Named only where a refund or a void waits for the principal, so a school without that rule doesn't read it.
  const approver = usePrincipalName(seesWaiting ? schoolId : '') || t('receiptPage.thePrincipal')

  // ── What the address asks for ──
  const raw = useSearch({ strict: false }) as PaymentsSearch
  const first: PaymentPreset = accountant ? 'mine' : 'reversed'
  const offered: readonly PaymentPreset[] = accountant ? ['today', 'month', 'reversed', ...(seesWaiting ? (['waiting'] as const) : []), 'unsent', 'all'] : [...(seesWaiting ? (['waiting'] as const) : []), 'today', 'month', 'all']
  const show = raw.show && offered.includes(raw.show) ? raw.show : undefined
  const preset = show ?? first
  const thisMonth = monthOf(today, calendar)
  const named = preset === 'month' && raw.month && raw.month !== monthKey(thisMonth) ? parseMonthKey(raw.month) : null
  // The Bikram Sambat tables hold 2000 to 2090; a month outside them opens this one.
  const linked = named && (calendar === 'ad' || (named.year >= 2000 && named.year < 2090)) ? named : null
  const linkedKey = linked ? monthKey(linked) : undefined
  const asked = useMemo(() => (linkedKey ? monthsPeriod([parseMonthKey(linkedKey)!], calendar) : undefined), [linkedKey, calendar])
  const monthLabel = linked ? `${monthName(linked, calendar, lang)} ${num(linked.year)}` : monthName(thisMonth, calendar, lang)
  const monthChip = linked && linked.year === thisMonth.year ? monthName(linked, calendar, lang) : monthLabel
  const typed = raw.q?.trim() ?? ''
  const search = typed.length >= 2 ? typed : ''
  const shown: RowsShown = search ? 'received' : preset === 'waiting' || preset === 'reversed' ? preset : 'received'

  const narrowed = !!raw.method || (!accountant && !!raw.by)

  const data = usePaymentsData({ schoolId, today, timeZone, calendar, me, reversals: preset === 'reversed', waiting: seesWaiting, delivery, methods: !phone, wallets, search, asked, everything: preset === 'all' && narrowed && !search })
  const askLive = seesWaiting && data.waitingReady

  // ── Words ──
  const dateOf = (iso: string) => schoolDayOf(iso, timeZone) ?? iso.slice(0, 10)
  const dayOf = (iso: string, year = false) =>
    calendar === 'bs' ? dayLabel(dateOf(iso), calendar, lang) : new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(dateOf(iso)))
  // Empty while the school's zone is unknown: a clock time read in another zone is wrong.
  const timeOf = (iso: string) => (timeZone ? formatSchoolTime(iso, { timeZone, language: i18n.language }) : '')
  /** A school that bills in dollars writes checks. */
  const checks = settings.currency === 'USD'
  const methodOf = (gateway: string | undefined) => (gateway === 'apple_pay' ? k('method.apple_pay') : gateway === 'cheque' && checks ? k('method.check') : formatPaymentGateway(gateway, t))
  /** "by cash", "by bank transfer": a method that isn't a name takes no capital inside a sentence. */
  const byMethod = (gateway: string | undefined) => (gateway === 'cash' || PAPER.includes(gateway ?? '') ? methodOf(gateway).toLocaleLowerCase(lang) : methodOf(gateway))
  /** British English joins a list with no comma before "and", as the page is written. */
  const listOf = (words: string[]) => new Intl.ListFormat(lang === 'ne' ? 'ne' : 'en-GB').format(words)
  const askers = useUserDisplayNames(data.waiting.map((r) => r.waiting?.askedBy))
  const staffName = (id: string) => askers[id] ?? t('receiptPage.someone')
  const nameOf = (r: PaymentRow) => (r.payment && paymentStudentLine(r.payment, t)) || r.payment?.receiptNumber || k('unnamed')
  const gradeOf = (r: PaymentRow) => (r.payment?.gradeLevel ? num(gradeLabelOf(r.payment.gradeLevel, t)) : undefined)

  // ── Rows ──
  const picked = paidAndTakenBy(search ? data.found.items : preset === 'mine' ? data.payments.mine : preset === 'unsent' ? data.unsent : preset === 'waiting' ? [] : data.payments[asked ? 'asked' : preset], raw.method, accountant ? undefined : raw.by)
  const rows: PaymentRow[] =
    shown === 'waiting' ? data.waiting.filter((r) => !r.payment || paidAndTakenBy([r.payment], raw.method, accountant ? undefined : raw.by).length > 0) : picked.map(rowOf)

  const onPages = [...(preset === 'all' ? data.payments.all : data.payments.month), ...data.payments.asked, ...data.payments.reversed]
  const gateways = [...new Set(onPages.map((p) => p.gateway as string).concat(raw.method && raw.method !== NOT_CASH ? raw.method : []))].sort()
  const takers = [...new Map(onPages.flatMap((p) => (p.paidBy && p.createdByName ? [[p.paidBy, p.createdByName] as const] : [])))].map(([value, label]) => ({ value, label }))

  // ── Jobs ──
  const download = useDownloadReceiptPdf()
  const share = useShareReceipt()
  const sendPapers = useSendPapers(schoolId)
  const reversals = usePaymentReversals(schoolId, { personas, rulesOn, askLive, approver, money })
  const deciding = useWaitingMoney(schoolId, { on: seesWaiting && data.waiting.length > 0, decides: decides(refundRight), nameOf: staffName, money })
  const take = () => void navigate({ to: '/counter' })
  const print = (p: Payment) => download.mutate({ schoolId, paymentId: p.id, receiptNumber: p.receiptNumber ?? undefined })
  const shareOne = (p: Payment) =>
    share.mutate(
      { paymentId: p.id, schoolId, receiptNumber: p.receiptNumber, title: t('receiptPage.shareTitle', { number: p.receiptNumber ?? '', name: nameOf(rowOf(p)) }) },
      { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(t('receiptPage.downloaded')) },
    )
  const send = async (payments: readonly Payment[]) => {
    try {
      const results = await sendPapers.mutateAsync(payments.map((p) => ({ kind: 'receipt' as const, id: p.id })))
      const went = results.filter((r) => r.status === 'sent' || r.status === 'already_sent').length
      const not = payments.length - went
      if (went) toast.success(payments.length === 1 && payments[0].payerName ? k('sentTo', { name: payments[0].payerName }) : k('sent', { count: went, n: num(went) }))
      if (not) toast.error(k('notSent', { count: not, n: num(not) }))
    } catch (err) {
      showErrorToast(financeErrorMessage(err, t) ?? k('notSent', { count: payments.length, n: num(payments.length) }), err)
    }
  }
  const daySheet = () => {
    const head = ['receipt', 'student', 'paidBy', 'amount', 'takenBy'].map((c) => k(`col.${c}`))
    const lines = data.payments.today.map((p) => [p.receiptNumber ?? '', timeOf(paymentMoment(p)), nameOf(rowOf(p)), methodOf(p.gateway), p.amount, p.createdByName ?? ''])
    const url = URL.createObjectURL(new Blob([[[head[0], '', ...head.slice(1)], ...lines].map((l) => l.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `payments-${today}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  // ── The table ──
  const sheet = paymentsSheet({
    t,
    accountant,
    rows: shown,
    month: monthName(thisMonth, calendar, lang),
    past: linked ? monthChip : undefined,
    all: preset === 'all',
    waits: !askLive && !(seesWaiting && data.waits.failed) ? undefined : decides(refundRight) ? 'yours' : 'theirs',
    unsent: data.unsent.length > 0 || preset === 'unsent',
    methods: gateways.map((value) => ({ value, label: methodOf(value) })),
    takers,
    nameOf,
    gradeOf,
    money,
    figure: (n) => money(n).replace(/^\D+/, ''),
    methodOf: (p) => methodOf(p.gateway),
    dated: preset === 'all' || !!asked,
    whenOf: (p) => (timeZone && paymentDay(p, timeZone) === today && !(preset === 'all' || asked) ? timeOf(paymentMoment(p)) : dayOf(paymentDay(p, timeZone), paymentDay(p, timeZone).slice(0, 4) !== today.slice(0, 4))),
    dayOf,
    staffName,
    onPrint: print,
    onSend: preset === 'unsent' && !search ? (p) => void send([p]) : undefined,
    busy: sendPapers.isPending,
    online,
  })
  // Another preset leaves a link's month behind.
  // An earlier month is the month preset with the link's month; on the chips it has its own.
  const go = useCallback(
    (next: ListSearch) =>
      void navigate({
        to: '/payments',
        search: ((prev: Record<string, unknown>) => ({ ...prev, ...next, show: next.show === 'past' ? 'month' : next.show, month: next.show === 'past' ? prev.month : undefined })) as never,
        replace: true,
      }),
    [navigate],
  )
  const address = useMemo(() => ({ ...raw, show: linked && show === 'month' ? 'past' : show }) as Record<string, unknown>, [raw, show, linked])
  const url = useTableUrlState(address, go, sheet)

  const reading = data.list.loading && !data.today
  const count = (value: number | undefined) => (value === undefined ? {} : { count: value })
  const countOf = (entries: Record<string, number | undefined>) => Object.fromEntries(Object.entries(entries).filter((e): e is [string, number] => e[1] !== undefined))
  const waits = askLive ? data.waiting.length : undefined
  const monthSums = asked ? data.askedMonth : data.thisMonth
  const counts = countOf(
    accountant
      ? { '': data.todayRead ? data.payments.mine.length : undefined, today: data.today?.count, month: data.thisMonth?.count, reversed: data.takenBack?.count, waiting: waits, unsent: data.todayRead ? data.unsent.length : undefined }
      : { '': data.takenBack?.count, waiting: waits, today: data.today?.count, month: data.thisMonth?.count },
  )

  // Opening the waiting preset on a desktop opens the first request with it, until it is closed.
  const [closed, setClosed] = useState<string | null>(null)
  const firstWaiting = shown === 'waiting' && !inDock && rows[0]?.id !== closed ? rows[0] : undefined
  const open = rows.find((r) => r.id === url.query.sel) ?? firstWaiting
  const close = () => {
    const id = open?.id
    setClosed(id ?? null)
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const openReceipt = (r: PaymentRow) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: r.waiting?.paymentId ?? r.id } })

  // ── State ──
  const source = search ? data.found : shown === 'reversed' ? data.reversed : shown === 'waiting' ? data.waits : data.list
  const ownDay = !search && (preset === 'mine' || preset === 'unsent')
  const failed = source.failed || (ownDay && data.list.earlierFailed && !data.todayRead)
  // A link to every payment, or to another month, opens the table even before this month's first payment.
  const further = !search && (preset === 'all' || !!asked)
  const nothingYet = preset !== 'all' && !asked && data.today?.count === 0 && data.thisMonth?.count === 0 && data.takenBack?.count === 0
  const state: ListStateKind | null = rows.length > 0 ? null : source.loading ? 'loading' : failed ? 'error' : further && !data.list.reached && !data.list.earlierFailed ? 'loading' : narrowed || search ? 'filtered' : 'empty'
  const none =
    shown === 'waiting' ? (
      <>
        <b className="font-semibold text-text-primary">{k('none.waits')}</b> {decides(refundRight) ? k('none.waitsForYou') : k('none.waitsForName', { name: approver })}
      </>
    ) : (
      k(preset === 'unsent' ? 'line.allSent' : preset === 'reversed' ? 'none.reversed' : preset === 'month' && !asked ? 'none.month' : preset === 'month' || preset === 'all' ? 'none.ever' : 'none.mine')
    )
  const stateView =
    state === 'error' ? (
      <ErrorState title={k('failed')} onRetry={() => void source.retry()} />
    ) : state === 'filtered' ? (
      <p aria-live="polite" className="m-0 mx-1 mt-4 text-phone-subhead leading-5.5 text-text-secondary">
        {k('none.filtered')}{' '}
        <button type="button" className={FACT_LINK} onClick={url.clear}>{k('none.showAll')}</button>
      </p>
    ) : state === 'empty' ? (
      <p aria-live="polite" className="m-0 mx-1 mt-4 text-phone-subhead leading-5.5 text-text-secondary">{none}</p>
    ) : undefined

  const paymentsLine = (key: string, n: number, amount: number) => k(`line.${key}`, { ...count(n), n: num(n), amount: money(amount) })
  const total = shown === 'reversed' ? roundMoney(rows.reduce((n, r) => n + (r.payment ? (takenBack(r.payment)?.amount ?? 0) : 0), 0)) : moneyIn(picked)
  const lineOf = (): string | undefined => {
    if (search) return k('line.found')
    if (preset === 'all') return narrowed ? undefined : k('line.all')
    if (asked && preset === 'month' && !narrowed && shown === 'received' && !data.list.earlierFailed) return k('line.month', { month: monthLabel })
    if (shown === 'waiting') return decides(refundRight) ? k('line.waitsForYou') : k('line.waits', { name: approver })
    // A voided row stays on an earlier month's list and counts as no payment.
    const counted = shown === 'reversed' ? rows.length : picked.filter((p) => !isVoided(p)).length
    if (narrowed) return data.list.reached ? paymentsLine(shown === 'reversed' ? 'reversed' : 'payments', counted, total) : undefined
    if (shown === 'reversed') return data.takenBack && paymentsLine('reversed', data.takenBack.count, data.takenBack.amount)
    if (ownDay) return !data.todayRead ? undefined : paymentsLine(preset, rows.length, total)
    const sums = preset === 'today' ? data.today : monthSums
    return sums && paymentsLine('payments', sums.count, sums.net)
  }

  // ── The page's action ──
  const deciderHere = shown === 'waiting' && decides(refundRight) && rows.length > 0
  const sendAll = preset === 'unsent' && !search && data.unsent.length > 0
  const action = sendAll
    ? { label: k('sendReceipts', { count: data.unsent.length, n: num(data.unsent.length) }), icon: Send, onPress: () => void send(data.unsent), enabled: online }
    : canTake && !deciderHere
      ? { label: k('take'), icon: Banknote, onPress: take, enabled: online }
      : null
  const asks = state === 'error'
  const sheetReady = !!data.today && data.today.count > 0 && (data.payments.today.length >= data.today.count || (data.list.complete && !data.list.failed))
  useDockPlace({
    shape: 'list',
    kind: 'Payment',
    searchLabel: nothingYet ? undefined : k('search'),
    asks,
    find: nothingYet ? undefined : {
      placeholder: k('search'),
      value: url.query.q ?? '',
      onChange: (value) => url.set({ q: value || undefined }),
      matches: search && !data.found.loading ? rows.length : undefined,
    },
    jobs: action ? { [action.label]: { onPress: action.onPress, icon: action.icon, enabled: action.enabled, words: sendAll } } : {},
  })
  usePageActions(
    inDock
      ? null
      : [
          ...(sheetReady ? [{ label: k('daySheet'), short: k('daySheet'), kind: 'plain' as const, icon: Download, onPress: daySheet, enabled: online }] : []),
          ...(action ? [{ label: action.label, short: action.label, kind: asks ? ('plain' as const) : ('filled' as const), icon: action.icon, onPress: action.onPress, enabled: action.enabled }] : []),
        ],
  )

  // ── The head ──
  const sub = data.today && !nothingYet ? k('today', { ...count(data.today.count), n: num(data.today.count), amount: money(data.today.net) }) : k('todayDate', { date: dayOf(today, true) })
  const readWell = !reading && !nothingYet && !data.list.failed && !data.list.earlierFailed
  // Nothing on this page is kept to send later, so another page's waiting saves aren't counted here.
  // With no internet the page's own line below says the time instead.
  const fresh = online && readWell ? <FreshLine asOf={data.readAt} timeZone={timeZone} waiting={0} /> : null
  // One sentence names the buttons that are off, and only those on this screen (a phone's rows have no Print).
  const printsInRows = !phone && shown === 'received' && rows.some((r) => r.payment?.receiptNumber) && !(preset === 'unsent' && !search)
  const off = [action && (sendAll ? 'send' : 'take'), printsInRows && 'print', !inDock && sheetReady && 'daySheet'].filter((job): job is string => !!job).map((job) => k(`offline.job.${job}`))
  const needs = off.length > 0 ? k('offline.needs', { count: off.length, what: listOf(off) }) : k('offline.newer')
  const readAt = data.readAt ? freshTime(data.readAt, data.payments.today.map(paymentMoment)) : null
  const offline = !online && (
    <div role="status" data-page-offline="" className="phone:-mb-2 flex items-center gap-2.5 rounded-xl bg-background-secondary px-3.5 py-2.5 text-sm leading-5.5 text-text-secondary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]">
      <WifiOff aria-hidden="true" className="h-5 w-5 flex-none" strokeWidth={1.75} />
      <span>
        <b className="font-semibold text-text-primary">{k('offline.title')}</b> {readAt && timeZone && `${k('offline.asOf', { time: timeOf(new Date(readAt).toISOString()) })} `}
        {needs.charAt(0).toLocaleUpperCase(lang) + needs.slice(1)}
      </span>
    </div>
  )

  const others = Object.entries(data.byMethod ?? {}).filter(([gateway, amount]) => gateway !== 'cash' && amount > 0)
  const otherMoney = roundMoney(others.reduce((n, [, amount]) => n + amount, 0))
  const otherNames = [...new Set(others.map(([gateway]) => gateway).sort((a, b) => PAPER.indexOf(a) - PAPER.indexOf(b)).map(byMethod))]
  const listed = listOf(otherNames)
  const showToday = (method: string) => url.set({ filters: { show: 'today', method }, sel: undefined })
  const cash = data.byMethod?.cash ?? 0
  const dot = <span aria-hidden="true" className="mx-1.5 text-text-tertiary">·</span>
  const band = data.thisMonth && !phone && (
    <p className="m-0 text-phone-subhead leading-5.5 tabular-nums text-text-secondary" data-clarity-mask="true">
      <b className="font-semibold text-text-primary">{money(data.thisMonth.net)}</b> {k('band.month')}
      {cash > 0 && (
        <>
          {dot}
          <button type="button" className={FACT_LINK} onClick={() => showToday('cash')}>{k('band.cash', { amount: money(cash) })}</button>
        </>
      )}
      {otherMoney > 0 && (
        <>
          {dot}
          <button type="button" className={FACT_LINK} onClick={() => showToday(others.length === 1 ? others[0][0] : NOT_CASH)}>{k('band.others', { amount: money(otherMoney), methods: listed })}</button>
        </>
      )}
    </p>
  )

  const look = () => {
    if (!open || phone) return undefined
    const words: LookWords = { name: nameOf(open), grade: gradeOf(open), money, methodOf, byMethod, dayOf, timeOf, dateOf, staffName }
    if (open.waiting) return <WaitingLook row={open} words={words} approver={approver} jobs={deciding.offered(open.waiting)} online={online} busy={deciding.busy} onClose={close} />
    const p = open.payment
    if (takenBack(p)) return <ReversedLook schoolId={schoolId} payment={p} words={words} onClose={close} />
    const { refund, undo } = data.waiting.some((w) => w.waiting?.paymentId === p.id) ? { refund: null, undo: null } : reversals.offered(p, paymentDay(p, timeZone) === today)
    return (
      <ReceivedLook
        schoolId={schoolId}
        payment={p}
        words={words}
        me={me}
        online={online}
        delivery={data.delivery?.find((d) => d.id === p.id)}
        jobs={{ onPrint: () => print(p), onShare: () => shareOne(p), refund, undo }}
        onClose={close}
      />
    )
  }

  const table = (
    <TableBeside kind="quick" className="scroll-mt-14" side={look()}>
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={counts}
        openId={phone ? undefined : open?.id}
        onOpen={(r) => {
          if (!r) close()
          else if (phone) openReceipt(r)
          else if (open?.id === r.id) close()
          else url.select(r.id)
        }}
        onRetry={() => void source.retry()}
        state={state}
        stateView={stateView}
        note={state ? undefined : lineOf()}
        onEndReached={search ? (data.found.hasMore ? data.found.loadMore : undefined) : preset === 'all' && data.list.hasMore ? data.list.loadMore : undefined}
      />
    </TableBeside>
  )
  const partly = shown !== 'received' && source.failed && rows.length > 0
  const retry = partly ? source.retry : data.list.retry
  const missing = (partly || data.list.earlierFailed) && (
    <div role="alert" className="flex items-start gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] py-3 pe-3 ps-3.5 text-text-primary">
      <TriangleAlert aria-hidden="true" className="mt-px h-5 w-5 flex-none text-[rgb(var(--state-danger-fg))]" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">{k(partly ? 'someFailed' : 'earlier.title')}</b>
        {!partly && <p className="m-0 mt-0.5 text-sm leading-5.5 text-text-secondary">{k('earlier.body')}</p>}
      </div>
      <Button variant="plain" onClick={() => void retry()}>
        <RefreshCw aria-hidden="true" className="text-[rgb(var(--state-danger-fg))]" />
        {k('earlier.retry')}
      </Button>
    </div>
  )

  const body = nothingYet ? (
    <>
      {offline}
      <CounterOpen schoolId={schoolId} today={today} money={money} canTake={canTake && online} />
    </>
  ) : (
    <>
      {offline}
      {band}
      {table}
      {missing}
    </>
  )
  const dialogs = (
    <>
      {reversals.dialogs}
      {deciding.dialog}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame title={k('title')} chrome="root" titleDisplay="content" className="bg-transparent">
        <PaymentsHead title={k('title')} sub={sub} fresh={fresh} />
        {body}
        {dialogs}
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex flex-col gap-4 px-6 pb-24 pt-2 touch:pt-6 lg:px-8">
      <PaymentsHead
        title={k('title')}
        sub={sub}
        fresh={fresh}
        actions={
          <PageActions
            primary={
              <>
                {sheetReady && (
                  <Button variant="plain" onClick={daySheet} disabled={!online}>
                    <Download aria-hidden="true" />
                    {k('daySheet')}
                  </Button>
                )}
                {action && (
                  <Button variant={asks ? 'plain' : 'filled'} onClick={action.onPress} disabled={!action.enabled || (sendAll && sendPapers.isPending)}>
                    <action.icon aria-hidden="true" />
                    {action.label}
                  </Button>
                )}
              </>
            }
          />
        }
      />
      {body}
      {dialogs}
    </div>
  )
}
