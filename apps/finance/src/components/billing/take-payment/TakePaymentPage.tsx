/**
 * Take a payment: one counter for a child or a family. Find the child or the
 * family; brothers and sisters come along; what they owe on the left, the
 * money on the right. Route: /finance/payments/record.
 */
import { useNavigate } from '@tanstack/react-router'
import { ReceiptText, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { useDownloadReceiptPdf, useSchoolFamilies } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useIsConcessionApprover } from '@edforge/abac'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { backendPending } from '../../../lib/backend-pending'
import { calendarKind, counterLate, counterOwed } from '../../../lib/finance'
import { lateText } from '../../shared/late-tone'
import { gradeLabelOf } from '../generate-invoice/labels'
import { WhoField } from '../bill/WhoField'
import { MoneyPanel } from './MoneyPanel'
import { OwedList } from './OwedList'
import { PaidPanel } from './PaidPanel'
import { Payer } from './Payer'
import { useTakePayment, type PaySearch } from './useTakePayment'

export function TakePaymentPage({ schoolId, search }: { schoolId: string; search: PaySearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const calendar = calendarKind(settings.calendarSystem)
  const families = useSchoolFamilies(schoolId)
  const download = useDownloadReceiptPdf()
  const p = useTakePayment(schoolId, search)
  const today = p.todayTotals
  // A counter discount is a concession: the same people who may adjust a charge.
  const discountApprover = useIsConcessionApprover(schoolId)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const sendPending = () => backendPending(k('pending.send'), ['POST send to guardians · invoice, receipt, statement (B10)'], { everyClick: true })
  const included = p.children.filter((c) => !p.left.has(c.studentId))
  const collectOf = (id: string) => p.lines.filter((l) => l.studentId === id && p.included.has(l.key)).reduce((n, l) => n + l.owed, 0)
  const owesAll = counterOwed(p.lines)
  const late = counterLate(p.lines)

  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center gap-4 rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]">
          <Wallet className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{k('title')}</h1>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('subtitle')}</p>
        </div>
        <span className="flex items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm">
          <ReceiptText className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
          <span>
            <b className="block text-[rgb(var(--text-primary))]">{today.received ? money(today.received.net) : '—'}</b>
            <span className="text-xs text-[rgb(var(--text-secondary))]">
              {today.received ? k('today.count', { count: today.received.count }) : today.failed ? (
                <>
                  {k('today.failed')}{' '}
                  <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={today.retry}>{k('today.retry')}</button>
                </>
              ) : k('today.counting')}
            </span>
            {today.truncated && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('today.short')}</span>}
          </span>
        </span>
        <Button variant="secondary" onClick={() => void navigate({ to: '/payments' })}>
          {k('cancel')}
        </Button>
      </header>

      {p.result ? (
        <PaidPanel result={p.result} money={money} onOpen={(id) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: id }, search: { recorded: true } as never })} onPrint={(id) => download.mutate({ schoolId, paymentId: id, receiptNumber: p.result?.recorded.find((r) => r.id === id)?.receiptNumber ?? undefined })} onSend={sendPending} onAnother={p.reset} />
      ) : !p.payer ? (
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <h2 className="text-lg font-bold text-[rgb(var(--text-primary))]">{k('find')}</h2>
          <WhoField schoolId={schoolId} tokens={[]} onChange={(next) => p.setTokens(next.slice(0, 1))} families={families.data ?? []} grades={[]} gradeLabel={gradeLabel} quick={[]} placeholder={k('findPlaceholder')} />
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('findHint')}</p>
        </section>
      ) : (
        <>
          <Payer
            schoolId={schoolId}
            family={p.familyInfo}
            children={p.children}
            left={p.left}
            onToggle={p.toggleChild}
            toCollect={collectOf}
            gradeLabel={gradeLabel}
            money={money}
            owesAll={owesAll}
            onSomeoneElse={p.reset}
            onAdd={(tk) => p.setTokens([...p.tokens, tk])}
            families={families.data ?? []}
          />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex items-baseline justify-between text-xs">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                  {included.length === 1 ? k('owed.titleOne', { who: included[0]!.name.split(' ')[0], count: p.included.size }) : k('owed.title', { count: p.included.size })}
                </h2>
                <span className="flex items-baseline gap-3">
                  {/* Late by the phone counter's rule: a repeated fee counts once (S3-11). */}
                  {late.amount > 0 && <span className={`font-semibold ${lateText(late.days)}`}>{k('owed.late', { amount: money(late.amount), count: late.days })}</span>}
                  <span className="text-[rgb(var(--text-secondary))]">{k('owed.oldestFirst')}</span>
                </span>
              </div>
              {p.failedToLoad ? (
                <p role="alert" className="rounded-2xl bg-[rgb(var(--state-danger-bg)/0.2)] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{k('loadFailed')}</p>
              ) : p.loading ? (
                <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
              ) : (
                <OwedList
                  children={included}
                  lines={p.lines}
                  included={p.included}
                  onIncluded={p.setIncluded}
                  allocation={p.allocation}
                  calendar={calendar}
                  lang={lang}
                  money={money}
                  onReviewDuplicates={(studentId) => void navigate({ to: '/accounts/$studentId', params: { studentId }, search: { tab: 'invoices' } as never })}
                  {...(discountApprover && !p.discountsDisabled ? { discounts: p.discounts, onDiscount: p.setDiscount } : {})}
                />
              )}
            </div>
            <div className="xl:sticky xl:top-4">
              <MoneyPanel
                received={p.received}
                onReceived={p.setReceived}
                presets={p.presets}
                onPreset={(preset) => {
                  if (preset.studentId) p.setIncluded(new Set(p.lines.filter((l) => l.studentId === preset.studentId && p.included.has(l.key)).map((l) => l.key)))
                  p.setAmount(preset.amount)
                }}
                ticked={p.included.size}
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
                allocation={p.allocation}
                children={included}
                plan={p.plan}
                paidToday={p.paidTodayOnAccount ? p.children[0]?.name || p.payerAccount?.studentFullName || p.payerAccount?.studentName || (p.payer?.kind === 'student' ? p.payer.name : '') : undefined}
                blocked={p.blocked}
                busy={p.busy}
                onRecord={() => void p.submit()}
                amount={p.amount}
                lang={lang}
                money={money}
                currency={settings.currency}
              />
              {p.error && <p role="alert" className="mt-3 rounded-xl bg-[rgb(var(--state-danger-bg)/0.2)] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">{p.error}</p>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
