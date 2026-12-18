/**
 * Take a payment on a phone (F-5): who is paying (search, expected today, who
 * owes), then the bills with the brothers' and sisters' unticked, the money,
 * and Take in the glass foot; then Taken, with the receipt as the guardian
 * gets it. The same rules and submit path as the wide counter
 * (useTakePayment): oldest first, one request per receipt with its
 * idempotency key kept on retry.
 */
import { useContext, useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Avatar, MobileCardList, MobileCardRow, MobilePageFrame, OfflineBanner, SearchBar, StickySaveBar } from '@edforge/ui'
import { ABACContext, useFinanceFlag } from '@edforge/abac'
import { useDownloadReceiptPdf, useSearchStudents } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { calendarKind, counterLate, counterOwed, dayLabel, type WhoToken } from '../../../lib/finance'
import { methodName } from '../../../lib/finance-words'
import { useShareReceipt } from '../../../lib/share-receipt'
import { amountInWords } from '../../../utils/amount-in-words'
import { formatTime } from '../../../utils/format-date'
import { gradeLabelOf } from '../generate-invoice/labels'
import { BillRows } from './BillRows'
import { CounterDone } from './CounterDone'
import { CounterLists } from './CounterFind'
import { DuplicateWarning } from './DuplicateWarning'
import { MoneyPanel } from './MoneyPanel'
import { PrintSlip } from './PrintSlip'
import { WaitingPayments } from './WaitingPayments'
import { ReceiptPaper, type ReceiptPaperProps } from './ReceiptSide'
import { useCounterDesk } from './useCounterDesk'
import { useTakePayment, type PaySearch } from './useTakePayment'

export function PhoneCounter({ schoolId, search }: { schoolId: string; search: PaySearch }) {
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
  const p = useTakePayment(schoolId, search, { phone: true })
  const timeZone = useSchoolTimeZone()
  const desk = useCounterDesk(schoolId, p.today, timeZone, { enabled: !p.payer, drawer: false })
  const download = useDownloadReceiptPdf()
  const share = useShareReceipt()
  const chequeClears = useFinanceFlag('finCheques')
  const userName = useContext(ABACContext)?.user?.name
  const [taken, setTaken] = useState<ReceiptPaperProps | null>(null)
  const [printing, setPrinting] = useState(false)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const leave = () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: '/payments' }))
  const task = { title: k('title'), onCancel: leave }
  const child = p.children[0]
  const name = child?.name || p.payerAccount?.studentFullName || p.payerAccount?.studentName || (p.payer?.kind === 'student' ? p.payer.name : '') || p.familyInfo?.name || ''
  const sibling = new Set(p.siblingBills.map((b) => b.studentId))
  const own = p.lines.filter((l) => !sibling.has(l.studentId))
  // One owed total and one late total on both counters: a repeated fee counts once (S1-11, S3-11).
  const owedAll = counterOwed(own)
  const late = counterLate(own)
  const a = p.allocation
  const ticked = p.lines.filter((l) => p.included.has(l.key))
  const openPayment = (paymentId: string) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId }, search: {} as never })
  const live: ReceiptPaperProps = {
    dateLabel: dayLabel(p.paidDate, calendar, lang),
    from: p.guardian?.name,
    student: name,
    grade: child?.grade ? gradeLabel(child.grade) : undefined,
    lines: ticked.map((l) => ({ key: l.key, label: l.kind === 'opening' ? c('previousDues') : l.fee, amount: a.paying.get(l.key) ?? 0 })).filter((l) => l.amount > 0),
    total: a.applied,
    words: a.applied > 0 ? amountInWords(a.applied, lang) : '',
    method: methodName(p.method, t),
    receivedBy: userName,
    balance: Math.max(0, owedAll - a.applied),
    money,
  }
  const next = () => {
    setTaken(null)
    p.reset()
  }
  const take = async () => {
    setTaken(live)
    await p.submit()
  }

  if (p.result && taken) {
    const shown = { ...taken, receiptNumber: p.result.recorded[0]?.receiptNumber, paid: p.result.recorded.length > 0, queued: !!p.result.queued }
    return (
      <MobilePageFrame title={k('title')} titleDisplay="hidden" task={task} bottomBar={<StickySaveBar primary={{ label: c('done.next'), onPress: next }} />}>
        <CounterDone
          result={p.result}
          from={p.guardian?.name ?? name}
          method={shown.method}
          student={{ studentId: child?.studentId, name }}
          left={shown.balance}
          money={money}
          onPrint={(paymentId, receiptNumber) => download.mutate({ schoolId, paymentId, receiptNumber })}
          onShare={(paymentId, receiptNumber) =>
            share.mutate({ paymentId, schoolId, receiptNumber, title: t('takePayment.phone.done.shareTitle', { name, number: receiptNumber ?? '' }) }, { onSuccess: (outcome) => outcome === 'downloaded' && toast.success(t('takePayment.phone.done.downloaded')) })
          }
          onPrintSlip={() => setPrinting(true)}
          timeZone={timeZone}
          onNext={next}
          onAccount={(studentId) => void navigate({ to: '/accounts/$studentId', params: { studentId } })}
          next={false}
        />
        {printing && <PrintSlip slip={shown} onDone={() => setPrinting(false)} />}
        <div className="my-4.5">
          <ReceiptPaper {...shown} />
        </div>
      </MobilePageFrame>
    )
  }

  if (!p.payer) {
    return (
      <>
        <OfflineBanner message={c('offline')} />
        <MobilePageFrame title={k('title')} titleDisplay="hidden" task={task}>
          <h1 className="font-display text-phone-title1 font-semibold leading-8.5 text-[rgb(var(--text-primary))]">{c('who')}</h1>
          <FindStudent schoolId={schoolId} onPick={(tk) => p.setTokens([tk])} />
          <WaitingPayments schoolId={schoolId} money={money} time={time} timeZone={timeZone} />
          <CounterLists desk={desk} money={money} gradeLabel={gradeLabel} onPick={(tk) => p.setTokens([tk])} />
        </MobilePageFrame>
      </>
    )
  }

  const takeLabel = p.blocked ?? (p.duplicate ? c('takeAgain', { amount: money(a.applied) }) : c('take', { amount: money(a.applied) }))
  const summary = [c('bills', { count: ticked.length }), p.guardian ? c('receiptTo', { name: p.guardian.name }) : null].filter(Boolean).join(' · ')

  return (
    <>
      <OfflineBanner message={c('offline')} />
      <MobilePageFrame
        title={k('title')}
        titleDisplay="hidden"
        task={task}
        state={p.failedToLoad ? 'error' : 'ready'}
        errorTitle={k('loadFailed')}
        bottomBar={<StickySaveBar summary={summary} primary={{ label: takeLabel, onPress: () => void take(), disabled: !!p.blocked || p.busy, busy: p.busy, busyLabel: t('takePayment.phone.recording') }} />}
      >
        <div className="flex items-center gap-3.5">
          <Avatar decorative name={name || '?'} src={personPicture('student', child?.studentId ?? p.payerAccount?.studentId)} className="h-14 w-14 text-lg" />
          <div className="min-w-0">
            <b className="block text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{name}</b>
            <small className="block text-sm text-[rgb(var(--text-secondary))]">
              {[child?.grade ? gradeLabel(child.grade) : '', p.guardian?.name].filter(Boolean).join(' · ')}
              {late.amount > 0 && <span className="text-[rgb(var(--state-warning-fg))]"> · {t('takePayment.phone.late', { amount: money(late.amount), count: late.days })}</span>}
            </small>
          </div>
          <button type="button" onClick={next} className="ml-auto min-h-11 self-center text-base font-medium text-[rgb(var(--tint))]">
            {c('change')}
          </button>
        </div>

        {p.paidTodayOnAccount && !p.duplicate && (
          <p role="note" className="m-0 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm leading-snug text-[rgb(var(--state-warning-fg))]">
            {t('takePayment.phone.paidToday', { name })}
          </p>
        )}

        {p.loading ? (
          <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
        ) : (
          <BillRows
            children={p.children.filter((x) => !p.left.has(x.studentId))}
            lines={p.lines}
            included={p.included}
            onIncluded={p.setIncluded}
            allocation={a}
            calendar={calendar}
            lang={lang}
            money={money}
            total={owedAll}
            siblings={p.siblingBills}
            picked={p.siblingPicks}
            onSibling={p.toggleSibling}
            guardian={p.guardian?.name}
            gradeLabel={gradeLabel}
          />
        )}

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
        {p.error && <p role="alert" className="m-0 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{p.error}</p>}
      </MobilePageFrame>
    </>
  )
}

function FindStudent({ schoolId, onPick }: { schoolId: string; onPick: (token: WhoToken) => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.phone.${key}`, o)
  const [query, setQuery] = useState('')
  const results = useSearchStudents(schoolId, query)
  const items = results.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <SearchBar value={query} onChange={setQuery} placeholder={k('search')} autoFocus />
      {query.length >= 2 && (
        <MobileCardList
          aria-label={k('results')}
          items={items}
          getKey={(s) => s.studentId}
          state={results.isLoading ? 'loading' : results.isError ? 'error' : items.length === 0 ? 'empty' : 'ready'}
          empty={{ title: k('noMatch', { query }) }}
          errorTitle={k('searchFailed')}
          onRetry={() => void results.refetch()}
          renderRow={(s) => (
            <MobileCardRow
              leading={<Avatar decorative name={s.fullName} src={personPicture('student', s.studentId)} size="md" className="ring-0" />}
              title={s.fullName}
              meta={[s.currentGradeLevel ? gradeLabelOf(s.currentGradeLevel, t) : '', s.studentNumber ? k('number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ')}
              onPress={() => onPick({ kind: 'student', studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, studentNumber: s.studentNumber })}
            />
          )}
        />
      )}
    </div>
  )
}
