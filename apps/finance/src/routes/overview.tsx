/**
 * Finance overview (design 2.0, modules/finance/overview/home). Route: /finance.
 *
 * Who to chase today, and what is in the drawer. The families more than 30
 * days late lead; then one sentence on this term's money, the people to phone,
 * what was taken at the counter and how late the unpaid money is. A figure the
 * server did not send is left out, never drawn as 0.
 */
import { useLayoutEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Banknote, ChevronRight, Download, Lock, Phone, Receipt, Send } from 'lucide-react'
import { useFinanceFlag, usePersonas } from '@edforge/abac'
import { useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { useFinanceSwitches, useFeeStructures, useSendFeeReminders } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import {
  Avatar,
  Button,
  ConfirmSheet,
  ErrorState,
  Figure,
  JobChip,
  MoreMenu,
  OfflineBanner,
  OverviewSection,
  OverviewTask,
  Skeleton,
  buttonVariants,
  cn,
  focusRing,
  useIsPhone,
  useOnlineStatus,
  type OverviewRow,
} from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useLocalNumbers } from '../hooks/useLocalNumbers'
import { useFinanceHome, type FinanceHome } from '../components/overview-home/useFinanceHome'
import { AuditExportDialog } from '../components/billing/audit/AuditExportDialog'
import { YearUnavailable } from '../components/shared/YearUnavailable'
import { isFinancePersona, moneyRight, type FinancePersona } from '../lib/money/rights'
import { CALL_AFTER_DAYS, CALL_FIRST, type LateFamily } from '../lib/money/home'
import { previousDuesOf } from '../lib/finance'
import { formatPaymentGateway } from '../components/billing/invoice-detail/gateway-label'

const CARD = 'rounded-2xl bg-background-secondary'
const DANGER_DAYS = 30

export function Overview() {
  useFramePage()
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { year } = useSearch({ strict: false }) as { year?: string }
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const data = useFinanceHome(schoolId, year, !!schoolId)

  if (!schoolId) return <p className="p-6 text-center text-sm text-text-tertiary">{t('overview.selectSchoolDescription')}</p>
  if (data.years.isError) return <YearUnavailable error={data.years.error} onRetry={() => void data.years.refetch()} />
  return <OverviewPage schoolId={schoolId} data={data} personas={personas} />
}

type Personas = FinancePersona[]

function OverviewPage({ schoolId, data, personas }: { schoolId: string; data: FinanceHome; personas: Personas }) {
  const { t, i18n } = useTranslation('payments')
  const { vals, num } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`financeHome.${key}`, vals(o))
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const ready = useFinanceSettingsReady()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => num(formatWhole(n))
  const accountant = personas.includes('accountant')
  const mayTake = moneyRight(personas, 'take-payment') === 'do'
  const mayBill = moneyRight(personas, 'bill-students') === 'do'
  const mayRemind = moneyRight(personas, 'remind-from-accounts') === 'do'
  const maySetUp = moneyRight(personas, 'fee-setup') === 'do'
  const drawerCloses = useFinanceFlag('finS6Contracts')
  const switches = useFinanceSwitches(schoolId, { canRead: mayRemind })
  const sends = mayRemind && switches.state === 'ready' && !!switches.data?.finRemindSend
  const [auditOpen, setAuditOpen] = useState(false)
  const title = accountant ? k('today') : k('title')
  // On a phone the shell's bar draws the title and the school.
  useLayoutEffect(() => publishPhoneChrome({ chrome: 'root', title, hideTabBar: false }).release, [title])

  const at = (time: string) => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(new Date(time))
  const day = new Date(`${data.today}T00:00:00Z`)
  const dayLine = accountant
    ? new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(day)
    : [data.term?.name, new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(day)].filter(Boolean).join(' · ')

  const summary = data.yearSummary
  const nothingBilled = summary.data?.totalInvoiced === 0 && summary.data.outstanding === 0
  const fees = useFeeStructures(nothingBilled ? schoolId : '')
  const setUp = nothingBilled && fees.data?.length === 0
  const loading = !ready || data.years.isLoading || (summary.isLoading && !summary.data)

  const head = (
    <header className={phone ? 'mb-3' : 'flex items-start gap-3 pb-5 pt-2'}>
      <div className="min-w-0 flex-1">
        {!phone && (
          <h1 className={/* allow-arbitrary-spacing: the page title, kit/shell.css .ph h1 (30px; 24px on iPad) */ 'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'}>
            {title}
          </h1>
        )}
        <p className="m-0 mt-1 text-sm leading-5 text-text-secondary">{dayLine}</p>
        {data.yearSummary.dataUpdatedAt > 0 && <p className="m-0 text-sm leading-5 text-text-secondary">{k('asOf', { time: at(new Date(data.yearSummary.dataUpdatedAt).toISOString()) })}</p>}
      </div>
      {!phone && <MoreMenu label={k('more')} items={[{ label: t('overviewPage.audit.action'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: () => setAuditOpen(true) }]} />}
    </header>
  )

  const frame = (body: ReactNode) => (
    <div data-page="finance-overview">
      {head}
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {body}
      {auditOpen && <AuditExportDialog schoolId={schoolId} settings={settings} today={data.today} onClose={() => setAuditOpen(false)} />}
    </div>
  )

  if (loading) {
    return frame(
      <div aria-busy="true">
        <p className="sr-only" role="status">{k('loading')}</p>
        <Skeleton className="mb-4.5 h-40 rounded-2xl" />
        <Skeleton className="mb-5.5 h-5 w-96 max-w-full rounded-full" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>,
    )
  }

  if (data.noYear) return frame(<p className={cn(CARD, 'm-0 px-4 py-3.5 text-sm text-text-secondary')}>{t('overviewPage.portrait.noYear')}</p>)

  if (setUp) return frame(<SetUp can={maySetUp} />)

  return frame(body())

  function body() {
    const families = data.families
    const counter = data.counter
    const job = (to: string) => () => void navigate({ to })

    const task = families && families.families.length > 0 && (
      <OverviewTask
        eyebrow={[k('needsYou'), data.late.dataUpdatedAt ? at(new Date(data.late.dataUpdatedAt).toISOString()) : undefined].filter(Boolean).join(' · ')}
        title={k('lateTitle', { count: families.families.length, days: CALL_AFTER_DAYS })}
        line={k(mayRemind ? 'lateLine' : 'lateLineOthers', { amount: money(families.total) })}
        extra={
          <div className="mt-4 [&>*]:phone:w-full">
            {sends ? (
              <SendReminders schoolId={schoolId} studentIds={families.families.flatMap((f) => f.studentIds)} families={families.families.length} online={online} />
            ) : (
              <a className={cn(buttonVariants({ variant: 'gray' }), 'no-underline')} href="/finance/accounts?chip=late" onClick={follow(job('/accounts?chip=late'))}>{k('seeLate')}</a>
            )}
            {sends && !online ? <p id="offline-hint" className="m-0 mt-2 text-phone-footnote text-text-secondary">{k('offlineHint')}</p> : null}
          </div>
        }
      />
    )

    const collected = data.collected && data.collected.billed > 0 && (
      <Collected amount={data.collected.amount} billed={data.collected.billed} term={data.collected.term} money={money} />
    )

    const jobs = (mayTake || mayBill) && (
      <div className="mb-5.5 flex flex-wrap gap-2.5" aria-label={k('jobs')} role="group">
        {mayTake && <JobChip icon={<Banknote aria-hidden="true" />} href="/finance/payments/record" onSelect={job('/payments/record')}>{k('takePayment')}</JobChip>}
        {mayBill && <JobChip icon={<Receipt aria-hidden="true" />} href="/finance/invoices/generate" onSelect={job('/invoices/generate')}>{k('billStudents')}</JobChip>}
      </div>
    )

    const drawer = counter && (
      <section aria-labelledby="drawer" className="mb-5 border-b-[0.5px] border-separator pb-4">
        <h3 id="drawer" className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{accountant ? k('yourDrawer') : k('counter')}</h3>
        <p className={/* allow-arbitrary-spacing: the counter's figure, kit .ov-dv (22px) */ 'ef-display m-0 mt-0.5 text-[22px] font-semibold leading-7 tabular-nums text-text-primary'}>{money(counter.total)}</p>
        <p className="m-0 mb-3 mt-0.5 text-phone-footnote text-text-secondary">
          {[
            k('inPayments', { count: counter.count }),
            counter.cash > 0 ? k('cashToCount', { amount: money(counter.cash) }) : undefined,
            counter.since ? k('since', { time: at(counter.since) }) : undefined,
          ].filter(Boolean).join(' · ')}
        </p>
        {accountant && drawerCloses ? (
          <Button variant="plain" className="-ml-3" onClick={job('/payments')}>
            <Lock aria-hidden="true" />
            {k('closeDrawer')}
          </Button>
        ) : (
          <a className={cn('text-sm font-medium text-tint-ink no-underline', focusRing)} href="/finance/payments" onClick={follow(job('/payments'))}>{k('seeToday')}</a>
        )}
      </section>
    )

    const calls = data.late.isError || (data.late.data && !families) ? (
      <section className="mb-5.5">
        <ErrorState size="inline" title={k('lateFailed')} onRetry={() => void data.late.refetch()} />
      </section>
    ) : families && families.families.length > 0 ? (
      <CallFirst families={families.families} money={money} onAll={job('/accounts?chip=late')} />
    ) : null

    const owed = data.owed?.ok && data.owed.owed > 0 && <Owed owed={data.owed} previous={previousDuesOf(data.summary)?.amount} money={money} onOpen={job('/accounts')} />

    const received = data.received
    const rows: OverviewRow[] = data.taken.map((p) => ({
      key: p.id,
      round: true,
      lead: <Avatar name={p.studentName ?? p.receiptNumber ?? ''} personKind="student" />,
      title: p.studentName ?? p.receiptNumber,
      sub: [p.studentName ? p.receiptNumber : undefined, p.gateway ? formatPaymentGateway(p.gateway, t) : undefined, p.paidAt ? at(p.paidAt) : undefined].filter(Boolean).join(' · '),
      value: money(p.amount),
      strong: true,
      href: `/finance/payments/${p.id}/receipt`,
      onSelect: () => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } }),
    }))
    const today = data.payments.isError ? (
      <OverviewSection title={k('receivedToday')} error={<ErrorState size="inline" title={k('paymentsFailed')} onRetry={() => void data.payments.refetch()} />} />
    ) : rows.length > 0 ? (
      <OverviewSection
        title={received ? <Figure name="paymentsToday" value={received.count}>{k('receivedTotal', { count: received.count, amount: money(received.net) })}</Figure> : k('receivedToday')}
        link={{ label: k('seeAll'), href: '/finance/payments', onSelect: job('/payments') }}
        rows={rows}
      />
    ) : null

    if (summary.isError) {
      return (
        <>
          {task}
          {jobs}
          <div className="mb-5.5">
            <ErrorState size="inline" title={k('figuresFailed')} description={k('figuresSafe')} onRetry={() => void summary.refetch()} />
          </div>
          {today}
        </>
      )
    }
    if (phone) return <>{task}{collected}{jobs}{drawer}{calls}{owed}{today}</>
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">{task}{collected}{jobs}{calls}</div>
        <div className="min-w-0">{drawer}{owed}{today}</div>
      </div>
    )
  }
}

/** A link that stays a link (open in a new tab works) and routes in place on a plain click. */
function follow(go: () => void) {
  return (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    go()
  }
}

function Collected({ amount, billed, term, money }: { amount: number; billed: number; term?: string; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const { num } = useLocalNumbers()
  const percent = Math.min(100, Math.round((amount / billed) * 100))
  return (
    <div className="mb-5.5 flex flex-wrap items-center gap-3 px-1 text-phone-subhead tabular-nums text-text-secondary">
      <span className="phone:basis-full">
        <Emphasised text={t(term ? 'financeHome.collectedTerm' : 'financeHome.collectedYear', { amount: money(amount), billed: money(billed), term: term?.toLocaleLowerCase() })} part={money(amount)} />
      </span>
      <span
        role="progressbar"
        aria-label={t('financeHome.collectedBar')}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="block h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-background-tertiary"
      >
        <span className="block h-full bg-text-secondary" style={{ width: `${percent}%` }} />
      </span>
      <b className="font-semibold text-text-primary">{term ? num(`${percent}%`) : <Figure name="paidSoFar" value={percent}>{num(`${percent}%`)}</Figure>}</b>
    </div>
  )
}

function Emphasised({ text, part }: { text: string; part: string }) {
  const at = text.indexOf(part)
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <b className="font-semibold text-text-primary">{part}</b>
      {text.slice(at + part.length)}
    </>
  )
}

function CallFirst({ families, money, onAll }: { families: LateFamily[]; money: (n: number) => string; onAll: () => void }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`financeHome.${key}`, vals(o))
  return (
    <section aria-labelledby="call-first" className="mb-5.5">
      <div className="mb-2 flex items-baseline gap-3">
        <h2 id="call-first" className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{k('callFirst')}</h2>
        <a className={cn('ml-auto text-sm font-medium text-tint-ink no-underline', focusRing)} href="/finance/accounts?chip=late" onClick={follow(onAll)}>
          {k('all', { count: families.length })}
        </a>
      </div>
      <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">
        {families.slice(0, CALL_FIRST).map((f, i) => (
          <div key={f.key} className={cn('flex min-h-15 items-center gap-3 py-2 pl-4 pr-3.5', i > 0 && 'border-t-[0.5px] border-separator')}>
            <Avatar name={f.guardian ?? f.child} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-phone-subhead font-semibold leading-5">
                {f.guardian ? (
                  <>
                    {f.guardian} <span className="font-normal text-text-secondary">{k('for', { name: f.child })}</span>
                  </>
                ) : (
                  f.child
                )}
              </span>
              <span className="block text-phone-footnote leading-4.5 text-text-secondary">
                {f.phone ? <>{f.phone} · </> : null}
                <span className={f.days > DANGER_DAYS ? 'text-state-danger-fg' : 'text-state-warning-fg'}>
                  {money(f.amount)} · {k('daysLate', { count: f.days })}
                </span>
              </span>
            </span>
            {f.phone && (
              <a href={`tel:${f.phone.replace(/[^+\d]/g, '')}`} aria-label={k('call', { name: f.guardian ?? f.child })} className={cn('grid h-11 w-11 flex-none place-items-center rounded-full bg-tint-soft text-tint-ink', focusRing)}>
                <Phone aria-hidden="true" className="h-4.5 w-4.5" />
              </a>
            )}
          </div>
        ))}
      </div>
      <p className="mx-1 mb-0 mt-2 text-phone-footnote text-text-secondary">{k('longestFirst')}</p>
    </section>
  )
}

function Owed({ owed, previous, money, onOpen }: { owed: Extract<NonNullable<FinanceHome['owed']>, { ok: true }>; previous?: number; money: (n: number) => string; onOpen: () => void }) {
  const { t } = useTranslation('payments')
  const ages = [
    { key: 'notDue', amount: owed.notDue.amount, color: 'bg-text-tertiary' },
    { key: 'late30', amount: owed.lateAges['1-30'].amount, color: 'bg-state-warning-mark' },
    { key: 'late60', amount: owed.lateAges['31-60'].amount, color: 'bg-state-danger-mark/60' },
    { key: 'over60', amount: owed.lateAges['60+'].amount, color: 'bg-state-danger-mark' },
  ]
  const label = (key: string) => t(`financeHome.age.${key}`)
  return (
    <section aria-labelledby="owed" className={cn(CARD, 'mb-5.5 px-4.5 py-4')}>
      <h3 id="owed" className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]"><Figure name="owed" value={owed.owed}>{t('financeHome.stillToCome', { amount: money(owed.owed) })}</Figure></h3>
      <div role="img" aria-label={ages.map((a) => `${label(a.key)} ${money(a.amount)}`).join(', ')} className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-background-tertiary">
        {ages.filter((a) => a.amount > 0).map((a) => <span key={a.key} className={cn('block h-full', a.color)} style={{ flexGrow: a.amount, flexBasis: 0 }} />)}
      </div>
      <div className="mt-2">
        {ages.map((a) => (
            <button key={a.key} type="button" onClick={onOpen} className={cn('flex min-h-7 w-full items-center gap-2 text-left text-sm touch:min-h-11', focusRing)}>
              <span aria-hidden="true" className={cn('h-2.5 w-2.5 flex-none rounded-sm', a.color)} />
              {label(a.key)}{' '}
              <b className="font-semibold tabular-nums">{money(a.amount)}</b>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5 text-text-tertiary" />
            </button>
        ))}
      </div>
      {previous ? <p className="m-0 mt-2 text-phone-footnote text-text-secondary">{t('financeHome.previousDues', { amount: money(previous) })}</p> : null}
    </section>
  )
}

function SetUp({ can }: { can: boolean }) {
  const { t } = useTranslation('payments')
  const { num } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string) => t(`financeHome.setUp.${key}`)
  const steps = ['charge', 'pay', 'bill']
  return (
    <section aria-labelledby="set-up" className={cn(CARD, 'px-5.5 py-5')}>
      <p className="m-0 text-phone-footnote font-semibold text-text-secondary">{k('eyebrow')}</p>
      <h2 id="set-up" className={/* allow-arbitrary-spacing: the card heading, kit.css .tc h2 (22/28) */ 'ef-display m-0 mt-2.5 text-[22px] leading-7'}>{k('title')}</h2>
      <p className="m-0 mt-1 text-sm leading-5 text-text-secondary">{k(can ? 'line' : 'lineOthers')}</p>
      {can && (
        <Button variant="filled" className="mt-4 phone:w-full" onClick={() => void navigate({ to: '/configuration/fee-structures' })}>{k('action')}</Button>
      )}
      <ol className="m-0 mt-4 list-none p-0">
        {steps.map((step, i) => (
          <li key={step} className="flex items-center gap-3 border-t-[0.5px] border-separator py-3">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-background-tertiary text-phone-footnote font-bold text-text-secondary">{num(i + 1)}</span>
            <span>
              <b className="block font-semibold">{k(`${step}.title`)}</b>
              <small className="text-phone-footnote text-text-secondary">{k(`${step}.line`)}</small>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function SendReminders({ schoolId, studentIds, families, online }: { schoolId: string; studentIds: string[]; families: number; online: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`financeHome.${key}`, vals(o))
  const send = useSendFeeReminders(schoolId)
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button variant="filled" aria-disabled={!online || undefined} aria-describedby={online ? undefined : 'offline-hint'} onClick={() => online && setAsking(true)}>
        <Send aria-hidden="true" />
        {k('sendReminders', { count: families })}
      </Button>
      <ConfirmSheet
        open={asking}
        presentation="auto"
        title={k('confirmTitle', { count: families })}
        body={k('confirmBody', { count: studentIds.length })}
        confirmLabel={k('sendReminders', { count: families })}
        busy={send.isPending}
        error={send.isError ? k('sendFailed') : undefined}
        onCancel={() => { send.reset(); setAsking(false) }}
        onConfirm={() =>
          send.mutate(studentIds, {
            onSuccess: ({ results }) => {
              const sent = results.filter((r) => r.status === 'sent' || r.status === 'already_sent').length
              const rest = results.length - sent
              toast(k('sent', { count: sent }), rest ? { description: k('notSent', { count: rest }) } : undefined)
              setAsking(false)
            },
          })
        }
      />
    </>
  )
}

export default Overview
