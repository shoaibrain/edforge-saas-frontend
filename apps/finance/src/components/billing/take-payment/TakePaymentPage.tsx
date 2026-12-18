/**
 * Take a payment on a wide screen (F-5): a workspace before anyone is picked
 * (search, expected today, who owes, the drawer), then the bills and the money
 * on the left with the receipt filling in beside them, then Taken. Route:
 * /finance/payments/record (the phone draws PhoneCounter).
 */
import { useContext, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, OfflineBanner, PageHero, useTaskFrame } from '@edforge/ui'
import { useCloseDrawer, useDownloadReceiptPdf, useSchoolFamilies } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { ABACContext, useFinanceFlag, useIsConcessionApprover } from '@edforge/abac'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { backendPending } from '../../../lib/backend-pending'
import { calendarKind, counterLate, counterOwed, dayLabel } from '../../../lib/finance'
import { methodName } from '../../../lib/finance-words'
import { useShareReceipt } from '../../../lib/share-receipt'
import { amountInWords } from '../../../utils/amount-in-words'
import { formatTime } from '../../../utils/format-date'
import { gradeLabelOf } from '../generate-invoice/labels'
import { CloseDrawerDialog } from '../payments-month/CloseDrawerDialog'
import { BillRows } from './BillRows'
import { CounterDone } from './CounterDone'
import { CounterFind } from './CounterFind'
import { DuplicateWarning } from './DuplicateWarning'
import { MoneyPanel } from './MoneyPanel'
import { PrintSlip } from './PrintSlip'
import { WaitingPayments } from './WaitingPayments'
import { ReceiptPaper, TakeBar, type ReceiptPaperProps } from './ReceiptSide'
import { useCounterDesk } from './useCounterDesk'
import { useTakePayment, type PaySearch } from './useTakePayment'

export function TakePaymentPage({ schoolId, search }: { schoolId: string; search: PaySearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.${key}`, o)
  const c = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const router = useRouter()
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const time = (iso: string | null | undefined) => (iso ? formatTime(iso, settings) : '')
  const calendar = calendarKind(settings.calendarSystem)
  const families = useSchoolFamilies(schoolId)
  const download = useDownloadReceiptPdf()
  const share = useShareReceipt()
  const p = useTakePayment(schoolId, search)
  const timeZone = useSchoolTimeZone()
  const desk = useCounterDesk(schoolId, p.today, timeZone, { enabled: !p.payer })
  const closeDrawer = useCloseDrawer(schoolId)
  const drawerContract = useFinanceFlag('finS6Contracts')
  const chequeClears = useFinanceFlag('finCheques')
  const [closing, setClosing] = useState(false)
  // The receipt as it was taken: what is owed reloads once the payment is recorded.
  const [taken, setTaken] = useState<ReceiptPaperProps | null>(null)
  const [printing, setPrinting] = useState(false)
  const userName = useContext(ABACContext)?.user?.name
  // A counter discount is a concession: the same people who may adjust a charge.
  const discountApprover = useIsConcessionApprover(schoolId)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const leave = () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: '/payments' }))
  const taskBar = useTaskFrame({ title: k('title'), onCancel: leave })

  const included = p.children.filter((c) => !p.left.has(c.studentId))
  const child = p.children[0]
  const name = child?.name || p.payerAccount?.studentFullName || p.payerAccount?.studentName || (p.payer?.kind === 'student' ? p.payer.name : '') || p.familyInfo?.name || ''
  const sibling = new Set(p.siblingBills.map((b) => b.studentId))
  const owesAll = counterOwed(p.lines.filter((l) => !sibling.has(l.studentId)))
  const late = counterLate(p.lines.filter((l) => !sibling.has(l.studentId)))
  const a = p.allocation
  const ticked = p.lines.filter((l) => p.included.has(l.key))
  const print = (paymentId: string, receiptNumber?: string) => download.mutate({ schoolId, paymentId, receiptNumber })
  const onShare = (paymentId: string, receiptNumber?: string) =>
    share.mutate({ paymentId, schoolId, receiptNumber, title: t('takePayment.phone.done.shareTitle', { name, number: receiptNumber ?? '' }) }, { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(t('takePayment.phone.done.downloaded')) })
  const openPayment = (paymentId: string) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId }, search: {} as never })
  // Wider than a phone the way out is the back link above the title, as on the approved screen ("‹ Payments").
  const back = { label: c('back'), href: '/finance/payments', onClick: () => void navigate({ to: '/payments' }), everyWidth: true }
  const takeLabel = p.duplicate ? c('takeAgain', { amount: money(a.applied) }) : c('take', { amount: money(a.applied) })
  const summary = [c('bills', { count: ticked.length }), p.guardian ? c('receiptTo', { name: p.guardian.name }) : null, p.plan.kind === 'several' ? t('takePayment.money.plan.several', { count: p.plan.count }) : null].filter(Boolean).join(' · ')

  if (!p.payer && !p.result) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <OfflineBanner message={c('offline')} />
        {taskBar ? (
          <h1 className="font-display text-phone-title1 font-semibold leading-8.5 text-[rgb(var(--text-primary))]">{c('who')}</h1>
        ) : (
          <PageHero variant="page" back={back} title={c('who')} description={c('whoSub')} />
        )}
        <WaitingPayments schoolId={schoolId} money={money} time={time} timeZone={timeZone} />
        <CounterFind
          schoolId={schoolId}
          desk={desk}
          families={families.data ?? []}
          gradeLabel={gradeLabel}
          money={money}
          time={time}
          onPick={(tk) => p.setTokens([tk])}
          onPrint={print}
          onOpenPayment={openPayment}
          onCloseDrawer={() => (drawerContract ? setClosing(true) : backendPending(t('paymentsMonth.pending.closeDay'), ['POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'], { everyClick: true }))}
        />
        {closing && (
          <CloseDrawerDialog
            dayLabel={dayLabel(p.today, calendar, lang)}
            inDrawer={desk.drawer.cash}
            money={money}
            isPending={closeDrawer.isPending}
            onClose={() => setClosing(false)}
            onSubmit={(countedCash, note) => closeDrawer.mutateAsync({ day: p.today, countedCash, ...(note ? { note } : {}) })}
          />
        )}
      </div>
    )
  }

  const live: ReceiptPaperProps = {
    dateLabel: dayLabel(p.paidDate, calendar, lang),
    dateSub: calendar === 'bs' ? dayLabel(p.paidDate, 'ad', lang) : undefined,
    from: p.guardian?.name,
    student: name,
    grade: child?.grade ? gradeLabel(child.grade) : undefined,
    lines: ticked.map((l) => ({ key: l.key, label: l.kind === 'opening' ? c('previousDues') : l.fee, amount: a.paying.get(l.key) ?? 0 })).filter((l) => l.amount > 0),
    total: a.applied,
    words: a.applied > 0 ? amountInWords(a.applied, lang) : '',
    method: methodName(p.method, t),
    receivedBy: userName,
    balance: Math.max(0, owesAll - a.applied),
    money,
  }
  const shown = p.result && taken ? { ...taken, receiptNumber: p.result.recorded[0]?.receiptNumber, paid: p.result.recorded.length > 0, queued: !!p.result.queued } : live
  const take = async () => {
    setTaken(live)
    await p.submit()
  }
  const next = () => {
    setTaken(null)
    p.reset()
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <OfflineBanner message={c('offline')} />
      {printing && <PrintSlip slip={shown} onDone={() => setPrinting(false)} />}
      {!taskBar && <PageHero variant="page" back={back} title={k('title')} menu={p.result ? <Button onClick={() => void navigate({ to: '/payments' })}>{c('done.done')}</Button> : undefined} />}
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col">
          {p.result ? (
            <CounterDone
              result={p.result}
              from={p.guardian?.name ?? name}
              method={shown.method}
              student={{ studentId: child?.studentId, name }}
              left={shown.balance}
              money={money}
              onPrint={print}
              onShare={onShare}
              onPrintSlip={() => setPrinting(true)}
              timeZone={timeZone}
              onNext={next}
              onAccount={(studentId) => void navigate({ to: '/accounts/$studentId', params: { studentId } })}
            />
          ) : (
            <>
              <div className="mb-4.5 mt-1.5 flex items-center gap-3.5">
                <Avatar decorative name={name || '?'} src={personPicture('student', child?.studentId)} className="h-14 w-14 text-lg" />
                <div className="min-w-0">
                  <b className="block text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{name}</b>
                  <small className="block text-sm text-[rgb(var(--text-secondary))]">
                    {[child?.grade ? gradeLabel(child.grade) : '', p.guardian?.name].filter(Boolean).join(' · ')}
                    {late.amount > 0 && <span className="text-[rgb(var(--state-warning-fg))]"> · {k('owed.late', { amount: money(late.amount), count: late.days })}</span>}
                  </small>
                </div>
                <button type="button" onClick={next} className="ml-auto self-center text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
                  {c('change')}
                </button>
              </div>
              {p.paidTodayOnAccount && !p.duplicate && (
                <p role="note" className="mb-4 rounded-xl bg-[rgb(var(--state-info-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-info-fg))]">
                  {t('takePayment.money.paidToday', { name })} {t('takePayment.money.paidTodayBody')}
                </p>
              )}
              {p.failedToLoad ? (
                <p role="alert" className="rounded-2xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{k('loadFailed')}</p>
              ) : p.loading ? (
                <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
              ) : (
                <BillRows
                  children={included}
                  lines={p.lines}
                  included={p.included}
                  onIncluded={p.setIncluded}
                  allocation={a}
                  calendar={calendar}
                  lang={lang}
                  money={money}
                  total={owesAll}
                  siblings={p.siblingBills}
                  picked={p.siblingPicks}
                  onSibling={p.toggleSibling}
                  guardian={p.guardian?.name}
                  gradeLabel={gradeLabel}
                  {...(discountApprover && !p.discountsDisabled ? { discounts: p.discounts, onDiscount: p.setDiscount } : {})}
                />
              )}
              <div className="mt-5">
                <MoneyPanel
                  received={p.received}
                  onReceived={p.setReceived}
                  presets={p.presets}
                  onPreset={(preset) => {
                    if (preset.studentId) p.setIncluded(new Set(p.lines.filter((l) => l.studentId === preset.studentId && p.included.has(l.key)).map((l) => l.key)))
                    p.setAmount(preset.amount)
                  }}
                  nameOf={(id) => p.children.find((x) => x.studentId === id)?.name.split(' ')[0] ?? ''}
                  method={p.method}
                  methods={p.methods}
                  onMethod={p.setMethod}
                  reference={p.reference}
                  onReference={p.setReference}
                  paidDate={p.paidDate}
                  onPaidDate={p.setPaidDate}
                  today={p.today}
                  calendar={calendar}
                  calendarSystem={settings.calendarSystem}
                  notes={p.notes}
                  onNotes={p.setNotes}
                  allocation={a}
                  amount={p.amount}
                  money={money}
                  currency={currency}
                  chequeClears={chequeClears}
                  warning={p.duplicate ? <DuplicateWarning duplicate={p.duplicate} from={p.guardian?.name ?? name} money={money} time={time} onOpen={openPayment} /> : undefined}
                />
              </div>
              {p.error && <p role="alert" className="mt-3 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{p.error}</p>}
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col lg:sticky lg:top-4">
          <h2 className="mb-2 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">{c('receipt')}</h2>
          <ReceiptPaper {...shown} />
          {!p.result && <TakeBar summary={summary} label={takeLabel} blocked={p.blocked} busy={p.busy} onTake={() => void take()} />}
        </div>
      </div>
    </div>
  )
}
