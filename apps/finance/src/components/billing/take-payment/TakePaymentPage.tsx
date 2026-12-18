/**
 * Take a payment on a computer or iPad (F-5, approved screen
 * finance/counter/take-payment): before anyone is picked, the counter's
 * workspace (search, expected today, who owes, the drawer being filled and what
 * was taken). Then three step cards like Bill students (Who, Bills, Payment)
 * with the receipt filling in beside them and, under it, what the payment will
 * do to the account, the drawer and the receipt. Then Taken, with What changed.
 * Route: /finance/payments/record (the phone draws PhoneCounter).
 */
import { useContext, useState } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { OfflineBanner, PageHero, useTaskFrame } from '@edforge/ui'
import { useCloseDrawer, useDownloadReceiptPdf } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { ABACContext, useFinanceFlag } from '@edforge/abac'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { backendPending } from '../../../lib/backend-pending'
import { calendarKind, dayLabel, manualMethodWord } from '../../../lib/finance'
import { methodName } from '../../../lib/finance-words'
import { useShareReceipt } from '../../../lib/share-receipt'
import { roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { amountInWords } from '../../../utils/amount-in-words'
import { formatTime } from '../../../utils/format-date'
import { gradeLabelOf } from '../generate-invoice/labels'
import { CloseDrawerDialog } from '../payments-month/CloseDrawerDialog'
import { CounterFind } from './CounterFind'
import { DeskDone } from './DeskDone'
import { DeskTake, type DeskEffect } from './DeskSide'
import { BillsStep, PaymentStep, WhoStep } from './DeskSteps'
import { cashGiven, drawerAfter, ownOwedAfter } from './desk-model'
import { DuplicateWarning } from './DuplicateWarning'
import { PrintSlip } from './PrintSlip'
import { WaitingPayments } from './WaitingPayments'
import { ReceiptPaper, type ReceiptPaperProps } from './ReceiptSide'
import { useCounterDesk } from './useCounterDesk'
import { useTakePayment, type PayResult, type PaySearch } from './useTakePayment'

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''

export function TakePaymentPage({ schoolId, search }: { schoolId: string; search: PaySearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.${key}`, o)
  const c = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const d = (key: string, o?: Record<string, unknown>) => t(`takePayment.desk.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const router = useRouter()
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  // Bill rows show bare figures; the step's total and the receipt carry the currency.
  const num = (n: number) => money(n).replace(/^[^0-9०-९-]+/, '')
  const time = (iso: string | null | undefined) => (iso ? formatTime(iso, settings) : '')
  const calendar = calendarKind(settings.calendarSystem)
  const download = useDownloadReceiptPdf()
  const share = useShareReceipt()
  const p = useTakePayment(schoolId, search)
  const timeZone = useSchoolTimeZone()
  const desk = useCounterDesk(schoolId, p.today, timeZone, { enabled: !p.payer })
  const closeDrawer = useCloseDrawer(schoolId)
  const drawerContract = useFinanceFlag('finS6Contracts')
  const chequeClears = useFinanceFlag('finCheques')
  const [closing, setClosing] = useState(false)
  // Cash handed over, typed; empty means the amount received.
  const [given, setGiven] = useState('')
  // The receipt and the payment's effect as they were when taken: what is owed and the drawer reload after.
  const [taken, setTaken] = useState<{ paper: ReceiptPaperProps; effect: DeskEffect } | null>(null)
  const [printing, setPrinting] = useState(false)
  const userName = useContext(ABACContext)?.user?.name
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const leave = () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: '/payments' }))
  const taskBar = useTaskFrame({ title: k('title'), onCancel: leave, ...(p.result ? { done: { label: c('done.done'), onPress: () => void navigate({ to: '/payments' }) } } : {}) })
  const print = (paymentId: string, receiptNumber?: string) => download.mutate({ schoolId, paymentId, receiptNumber })
  const openPayment = (paymentId: string) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId }, search: {} as never })
  // Wider than a phone the way out is the back link above the title, as on the approved screen ("‹ Payments").
  const back = { label: c('back'), href: '/finance/payments', onClick: () => void navigate({ to: '/payments' }), everyWidth: true }

  if (!p.payer && !p.result) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <OfflineBanner message={c('offline')} />
        {taskBar ? (
          <h1 className="font-display text-phone-title1 font-semibold leading-8.5 text-[rgb(var(--text-primary))]">{c('who')}</h1>
        ) : (
          // The approved desktop names the school's size here ("2,412 students · 517 owe money this term");
          // that needs the accounts summary, a read past this page's request budget, so the line stays the hint.
          <PageHero variant="page" back={back} title={c('who')} description={c('whoSub')} />
        )}
        <WaitingPayments schoolId={schoolId} money={money} time={time} timeZone={timeZone} />
        <CounterFind
          schoolId={schoolId}
          desk={desk}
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

  const child = p.children[0]
  const grade = child?.grade || p.payerAccount?.gradeLevel
  const name = child?.name || p.payerAccount?.studentFullName || p.payerAccount?.studentName || (p.payer?.kind === 'student' ? p.payer.name : '') || p.familyInfo?.name || ''
  const sibling = new Set(p.siblingBills.map((b) => b.studentId))
  const a = p.allocation
  const ticked = p.lines.filter((l) => p.included.has(l.key))
  const cash = cashGiven(given, p.amount, a.applied)
  const isCash = p.method === 'cash'
  const blocked = p.blocked ?? (isCash && cash.short > 0 ? d('blockedShort') : null)
  const reference = isCash ? '' : p.reference.trim()
  const owedAfter = ownOwedAfter(p.lines, a.paying, sibling)
  const effect: DeskEffect = {
    account: p.payer?.kind === 'family' ? p.familyInfo?.name || name : firstName(name),
    owedAfter,
    ...(desk.drawerKnown ? { drawer: { mine: desk.accountant, before: desk.drawer.total, after: drawerAfter(desk.drawer.total, a.applied) } } : {}),
    ...(p.guardian?.name ? { guardian: firstName(p.guardian.name) } : {}),
  }
  const live: ReceiptPaperProps = {
    dateLabel: dayLabel(p.paidDate, calendar, lang),
    dateSub: calendar === 'bs' ? dayLabel(p.paidDate, 'ad', lang) : undefined,
    from: p.guardian?.name,
    student: name,
    grade: grade ? gradeLabel(grade) : undefined,
    lines: ticked.map((l) => ({ key: l.key, label: l.kind === 'opening' ? c('previousDues') : l.fee, amount: a.paying.get(l.key) ?? 0 })).filter((l) => l.amount > 0),
    total: a.applied,
    words: a.applied > 0 ? amountInWords(a.applied, lang) : '',
    method: methodName(p.method, t),
    ...(reference ? { reference } : {}),
    receivedBy: userName,
    balance: owedAfter,
    money,
  }
  const shown = p.result && taken ? { ...taken.paper, receiptNumber: p.result.recorded[0]?.receiptNumber, paid: p.result.recorded.length > 0, queued: !!p.result.queued } : live
  const take = async () => {
    if (blocked || p.busy) return
    setTaken({ paper: live, effect })
    await p.submit()
  }
  const next = () => {
    setTaken(null)
    setGiven('')
    p.reset()
  }
  const amountHint = a.overpaid
    ? t('takePayment.money.overpaid', { method: manualMethodWord(t, p.method), amount: money(a.toCollect) })
    : a.leftAfter > 0 && p.amount > 0
      ? c('stays', { amount: money(a.leftAfter) })
      : a.toCollect > 0
        ? c('clearsAll')
        : t('takePayment.money.nothing')
  const warning = p.duplicate ? (
    <DuplicateWarning duplicate={p.duplicate} from={p.guardian?.name ?? name} money={money} time={time} onOpen={openPayment} />
  ) : p.paidTodayOnAccount ? (
    <p role="note" className="rounded-xl bg-[rgb(var(--state-info-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-info-fg))]">
      {t('takePayment.money.paidToday', { name })} {t('takePayment.money.paidTodayBody')}
    </p>
  ) : undefined
  // Each bill says how late it is (the Bills step), so the who line is the class and the guardian, as approved.
  const whoLine = [grade ? gradeLabel(grade) : '', p.guardian?.name].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-5 p-6">
      <OfflineBanner message={c('offline')} />
      {printing && <PrintSlip slip={shown} onDone={() => setPrinting(false)} />}
      {!taskBar && <PageHero variant="page" back={back} title={k('title')} />}
      <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-start gap-7">
        <div className="flex min-w-0 flex-col">
          {p.result && taken ? (
            <DeskDone
              result={p.result}
              from={p.guardian?.name ?? name}
              method={shown.method}
              student={{ studentId: child?.studentId, name }}
              effect={effectTaken(taken.effect, p.result)}
              money={money}
              onPrint={print}
              onShare={(paymentId, receiptNumber) =>
                share.mutate({ paymentId, schoolId, receiptNumber, title: t('takePayment.phone.done.shareTitle', { name, number: receiptNumber ?? '' }) }, { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(t('takePayment.phone.done.downloaded')) })
              }
              onPrintSlip={() => setPrinting(true)}
              onNext={next}
              onAccount={(studentId) => void navigate({ to: '/accounts/$studentId', params: { studentId } })}
              timeZone={timeZone}
            />
          ) : (
            <>
              <WhoStep studentId={child?.studentId} name={name} line={whoLine} onChange={next} />
              <BillsStep
                lines={p.lines}
                included={p.included}
                onIncluded={p.setIncluded}
                allocation={a}
                siblings={p.siblingBills}
                picked={p.siblingPicks}
                onSibling={p.toggleSibling}
                guardian={p.guardian?.name}
                firstName={(id) => firstName(p.children.find((x) => x.studentId === id)?.name ?? '')}
                gradeLabel={gradeLabel}
                calendar={calendar}
                lang={lang}
                num={num}
                money={money}
                loading={p.loading}
                failed={p.failedToLoad}
              />
              <PaymentStep
                applied={a.applied}
                method={p.method}
                methods={p.methods}
                onMethod={p.setMethod}
                amountText={p.received === '' && p.amount > 0 ? String(p.amount) : p.received}
                onAmount={p.setReceived}
                amountHint={amountHint}
                overpaid={a.overpaid}
                givenText={given}
                onGiven={(v) => setGiven((prev) => sanitizeAmountInput(v, prev))}
                cash={cash}
                reference={p.reference}
                onReference={p.setReference}
                chequeClears={chequeClears}
                currency={currency}
                money={money}
                warning={warning}
                error={p.error}
                onRetry={() => void take()}
              />
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col lg:sticky lg:top-4">
          <h2 className="mb-2 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">{c('receipt')}</h2>
          {/* The approved paper heads with the school's name, address and PAN: the counter reads none of them (no read in its budget), so the paper starts at the receipt number. */}
          <ReceiptPaper {...shown} />
          {!p.result && (
            <DeskTake
              effect={effect}
              money={money}
              receipts={p.plan.kind === 'several' ? t('takePayment.money.plan.several', { count: p.plan.count }) : undefined}
              offline={!p.online}
              label={p.duplicate ? c('takeAgain', { amount: money(a.applied) }) : c('take', { amount: money(a.applied) })}
              blocked={blocked}
              busy={p.busy}
              onTake={() => void take()}
            />
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * What changed, from the effect as it was when Take was pressed: the drawer
 * gains what was recorded (or queued). When a later request failed, part of
 * the money was not recorded, so what the account still owes is not known
 * here and the row is left out.
 */
function effectTaken(before: DeskEffect, result: PayResult): DeskEffect {
  const total = roundMoney(result.recorded.reduce((n, p) => n + p.amount, 0) + (result.queued?.amount ?? 0))
  return {
    ...before,
    ...(result.failed ? { owedAfter: undefined } : {}),
    ...(before.drawer ? { drawer: { ...before.drawer, after: drawerAfter(before.drawer.before, total) } } : {}),
  }
}
