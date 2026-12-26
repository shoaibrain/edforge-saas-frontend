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
import { Banknote, ChartColumn, ChevronRight, Lock, Phone, Receipt, RefreshCw, Send } from 'lucide-react'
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
  InlineAlert,
  JobChip,
  OfflineBanner,
  OverviewTask,
  PageSchoolLine,
  Skeleton,
  buttonVariants,
  cn,
  focusRing,
  useIsPhone,
  useOnlineStatus,
} from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useLocalNumbers } from '../hooks/useLocalNumbers'
import { useFinanceHome, type FinanceHome } from '../components/overview-home/useFinanceHome'
import { YearUnavailable } from '../components/shared/YearUnavailable'
import { isFinancePersona, moneyRight, type FinancePersona } from '../lib/money/rights'
import { CALL_AFTER_DAYS, CALL_FIRST, type LateFamily } from '../lib/money/home'
import { previousDuesOf } from '../lib/finance'
import { formatPaymentGateway } from '../components/billing/invoice-detail/gateway-label'

const CARD = 'rounded-2xl bg-background-secondary'
// The drawing's chip stays 36px with 14px words on touch; its hit area reaches 44.
const JOB_SIZE = 'touch:h-9 touch:pl-3 touch:pr-3.5 touch:text-sm'
const DANGER_DAYS = 30

export function OverviewHome() {
  useFramePage()
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { year } = useSearch({ strict: false }) as { year?: string }
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const data = useFinanceHome(schoolId, year, !!schoolId)

  if (!schoolId) return <p className="p-6 text-center text-sm text-text-tertiary">{t('overview.selectSchoolDescription')}</p>
  if (data.yearRead.isError) return <YearUnavailable error={data.yearRead.error} onRetry={() => void data.yearRead.refetch()} />
  return <OverviewPage schoolId={schoolId} data={data} personas={personas} />
}

const OFFLINE = 'finance-offline'
const SEND_HINT = 'finance-send-hint'
const REPORTS = '/reports/collections'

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
  const title = accountant ? k('today') : k('title')
  // On a phone the shell's bar draws the title and the school.
  useLayoutEffect(() => publishPhoneChrome({ chrome: 'root', title, hideTabBar: false }).release, [title])

  const at = (time: string) => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone: data.timeZone }).format(new Date(time))
  const day = new Date(`${data.today}T00:00:00Z`)
  const dayLine = accountant
    ? new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(day)
    : [data.term?.name, new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(day)].filter(Boolean).join(' · ')

  const summary = data.yearSummary
  const nothingBilled = summary.data?.totalInvoiced === 0 && summary.data.outstanding === 0
  const fees = useFeeStructures(nothingBilled ? schoolId : '')
  const setUp = nothingBilled && fees.data?.length === 0
  const loading = !ready || data.loading

  const head = (
    <header className={phone ? 'mb-3' : 'flex items-start gap-3 pb-5 pt-2 touch:pb-3.5 touch:pt-0'}>
      <div className="min-w-0 flex-1">
        {!phone && (
          <h1 className={/* allow-arbitrary-spacing: the page title, kit .f-lt and .f-hd h1 (30/36) */ 'ef-display m-0 text-[30px] leading-9 tracking-[-0.01em] touch:mt-1 touch:tracking-[-0.02em]'}>
            {title}
          </h1>
        )}
        {/* The sidebar names the school on a computer and the shell's bar on a phone; a tablet names it here, when there is more than one. */}
        {!phone && <PageSchoolLine className="hidden touch:flex" />}
        <p className="m-0 mt-0.5 text-sm leading-5 text-text-secondary touch:text-phone-subhead">{dayLine}</p>
        {data.yearSummary.dataUpdatedAt > 0 && <p className={/* kit .f-hd p: 14px on a computer, the fresh line's 13px on a phone or tablet */ 'm-0 mt-0.5 text-sm leading-5 tabular-nums text-text-secondary touch:text-phone-footnote touch:leading-4.5'}>{k('asOf', { time: at(new Date(data.yearSummary.dataUpdatedAt).toISOString()) })}</p>}
      </div>
      {/* A computer has Reports here; a phone or tablet has it among the jobs. */}
      {!phone && (
        <Button variant="plain" className="touch:hidden" onClick={() => void navigate({ to: REPORTS })}>
          <ChartColumn aria-hidden="true" />
          {k('reports')}
        </Button>
      )}
    </header>
  )

  const kept = data.yearSummary.dataUpdatedAt
  const off = online ? undefined : OFFLINE

  const frame = (body: ReactNode) => (
    <div data-page="finance-overview">
      {head}
      <div id={OFFLINE} data-page-offline="" className="contents">
        <OfflineBanner
          offline={!online}
          className="mb-5"
          message={
            <>
              <b className="font-semibold text-text-primary">{k('offline')}</b> {kept ? k('offlineSince', { time: at(new Date(kept).toISOString()) }) : k('offlineNothing')}
            </>
          }
        />
      </div>
      {body}
    </div>
  )

  // Offline with nothing kept: the reads are paused, so there is nothing to state yet.
  if (!online && !kept) return frame(null)

  if (loading) {
    return frame(
      <div aria-busy="true">
        <p className="sr-only" role="status">{k('loading')}</p>
        <LoadingCards />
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
        className="mb-4 px-5 phone:p-5 dark:border-0 dark:shadow-raised [&_h2]:tracking-[-0.01em] [&_p]:text-phone-subhead [&_p]:leading-5.25"
        eyebrow={<span className="leading-5.5">{[k(!mayRemind && personas.includes('vice-principal') ? 'lateFees' : 'needsYou'), data.late.dataUpdatedAt ? at(new Date(data.late.dataUpdatedAt).toISOString()) : undefined].filter(Boolean).join(' · ')}</span>}
        title={k('lateTitle', { count: families.families.length, days: CALL_AFTER_DAYS })}
        line={k(mayRemind ? 'lateLine' : 'lateLineOthers', { amount: money(families.total) })}
        extra={
          <div className="mt-4 [&>*]:phone:w-full">
            {sends ? (
              <SendReminders schoolId={schoolId} studentIds={families.families.flatMap((f) => f.studentIds)} families={families.families.length} online={online} />
            ) : (
              <a className={cn(buttonVariants({ variant: 'gray' }), 'no-underline')} href="/finance/accounts?chip=late" onClick={follow(job('/accounts?chip=late'))}>{k('seeLate')}</a>
            )}
          </div>
        }
      />
    )

    const collected = data.collected && data.collected.billed > 0 && (
      <Collected amount={data.collected.amount} billed={data.collected.billed} term={data.collected.term} money={money} />
    )

    // Without the term's read the line above falls back to the year, so say what is missing.
    const termUnread = data.termFailed && (
      <section className="mb-5.5">
        <ErrorState size="inline" title={k('termFailed')} onRetry={data.retryTerm} />
      </section>
    )
    const feesUnread = nothingBilled && fees.isError && (
      <section className="mb-5.5">
        <ErrorState size="inline" title={k('feesFailed')} onRetry={() => void fees.refetch()} />
      </section>
    )
    const totalUnread = data.totalFailed && !data.payments.isError && (
      <section className="mb-5">
        <ErrorState size="inline" title={k('totalFailed')} onRetry={data.retryTotal} />
      </section>
    )

    // Without a money job the row holds Reports alone, which a computer shows in the header instead.
    const jobs = (
      <div className={cn('mb-10.5 flex flex-wrap gap-2 phone:mb-2', !mayTake && !mayBill && 'hidden phone:flex touch:flex')} aria-label={k('jobs')} role="group">
        {mayTake && <JobChip disabledReasonId={off} className={JOB_SIZE} icon={<Banknote aria-hidden="true" />} href="/finance/payments/record" onSelect={job('/payments/record')}>{k('takePayment')}</JobChip>}
        {mayBill && <JobChip disabledReasonId={off} className={JOB_SIZE} icon={<Receipt aria-hidden="true" />} href="/finance/invoices/generate" onSelect={job('/invoices/generate')}>{k('billStudents')}</JobChip>}
        <JobChip className={cn(JOB_SIZE, 'hidden phone:inline-flex touch:inline-flex')} icon={<ChartColumn aria-hidden="true" />} href={`/finance${REPORTS}`} onSelect={job(REPORTS)}>{k('reports')}</JobChip>
      </div>
    )

    const drawer = counter && (
      <section aria-labelledby="drawer" className="mb-10 border-b-[0.5px] border-separator pb-4 pt-0.5 phone:mb-5.5">
        <h3 id="drawer" className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{k('counter')}</h3>
        <p className={/* allow-arbitrary-spacing: the counter's figure, kit .ov-dv (22px) */ 'ef-display m-0 mt-0.5 text-[22px] leading-7 tabular-nums text-text-primary'}>{money(counter.total)}</p>
        <p className="m-0 mb-3 mt-0.5 text-phone-footnote leading-4.5 text-text-secondary">
          {[
            k('inPayments', { count: counter.count }),
            counter.cash > 0 ? k('inCash', { amount: money(counter.cash) }) : undefined,
            counter.since ? k('since', { time: at(counter.since) }) : undefined,
          ].filter(Boolean).join(' · ')}
        </p>
        {accountant && drawerCloses ? (
          <Button variant="plain" className="-ml-3" aria-disabled={!online || undefined} aria-describedby={off} onClick={() => online && job('/payments')()}>
            <Lock aria-hidden="true" />
            {k('closeDrawer')}
          </Button>
        ) : (
          <a className={cn('relative inline-flex min-h-5.5 items-center text-sm font-medium leading-5.5 text-tint no-underline after:absolute after:inset-x-0 after:-inset-y-px after:content-[""] touch:min-h-6.5', focusRing)} href="/finance/payments" onClick={follow(job('/payments'))}>{k('seeToday')}</a>
        )}
      </section>
    )

    const calls = data.late.isError || (data.late.data && !families) ? (
      <section className="mb-5.5">
        <ErrorState size="inline" title={k('lateFailed')} onRetry={() => void data.late.refetch()} />
      </section>
    ) : families && families.families.length > 0 ? (
      <CallFirst families={families.families} money={money} onAll={job('/accounts?chip=late')} onReports={job(REPORTS)} />
    ) : null

    const owed = data.owed?.ok && data.owed.owed > 0 && <Owed owed={data.owed} previous={previousDuesOf(data.summary)?.amount} money={money} onOpen={job('/accounts')} />

    const received = data.received
    const receivedTitle = received ? <Figure name="paymentsToday" value={received.count}>{k('receivedTotal', { count: received.count, amount: money(received.net) })}</Figure> : k('receivedToday')
    const today = data.payments.isError ? (
      <Group id="received" title={k('receivedToday')}>
        <ErrorState size="inline" title={k('paymentsFailed')} onRetry={() => void data.payments.refetch()} />
      </Group>
    ) : data.taken.length > 0 ? (
      <Group id="received" title={receivedTitle} link={{ label: k('seeAll'), href: '/finance/payments', onSelect: job('/payments') }}>
        <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">
          {data.taken.map((p) => (
            <a
              key={p.id}
              href={`/finance/payments/${p.id}/receipt`}
              onClick={follow(() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } }))}
              className={cn('flex min-h-14 items-center gap-3 bg-background-secondary px-4 py-2 text-text-primary no-underline', focusRing)}
            >
              <Avatar name={p.studentName ?? p.receiptNumber ?? ''} decorative />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-base font-medium leading-5.5">{p.studentName ?? p.receiptNumber}</span>
                <span className="block text-phone-footnote leading-4.5 text-text-secondary">
                  {[p.studentName ? p.receiptNumber : undefined, p.gateway ? formatPaymentGateway(p.gateway, t) : undefined, p.paidAt ? at(p.paidAt) : undefined].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="flex-none whitespace-nowrap text-phone-footnote leading-4.5 tabular-nums">{money(p.amount)}</span>
            </a>
          ))}
        </div>
      </Group>
    ) : null
    const receivedBlock = (
      <>
        {totalUnread}
        {today}
      </>
    )

    if (summary.isError) {
      return (
        <>
          {task}
          {jobs}
          <InlineAlert variant="danger" className="mb-3.5 border-0 text-text-primary">
            <span className="flex items-start gap-3">
              <span className="min-w-0 flex-1">
                <b className="block font-semibold">{k('figuresFailed')}</b>
                <span className="mt-0.5 block text-text-secondary">{k('figuresSafe')}</span>
              </span>
              <Button variant="plain" className="-my-1.5 -mr-2 flex-none" onClick={() => void summary.refetch()}>
                <RefreshCw aria-hidden="true" />
                {k('tryAgain')}
              </Button>
            </span>
          </InlineAlert>
          {termUnread}
          {receivedBlock}
        </>
      )
    }
    if (phone) return <>{feesUnread}{task}{collected}{termUnread}{jobs}{drawer}{calls}{owed}{receivedBlock}</>
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">{feesUnread}{task}{collected}{termUnread}{jobs}{calls}</div>
        <div className="min-w-0">{drawer}{owed}{receivedBlock}</div>
      </div>
    )
  }
}

/** The page's shape while it loads: the late card, the collected line and two columns of cards. */
function LoadingCards() {
  return (
    <>
      <div className={cn(CARD, 'mb-4 p-5')}>
        <Skeleton className="h-3.5 w-2/5 rounded-full" />
        <Skeleton className="mt-4.5 h-5.5 w-4/5 rounded-full" />
        <Skeleton className="mt-2 h-3.5 w-3/5 rounded-full" />
        <Skeleton className="mt-4.5 h-11 w-full rounded-xl sm:w-52" />
      </div>
      <Skeleton className="mx-1 mb-5.5 h-3.5 w-3/5 rounded-full" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className={cn(CARD, 'p-5')}>
          <Skeleton className="h-4 w-1/3 rounded-full" />
          <div className="mt-4.5 flex h-30 items-end gap-2.5">
            {['h-[60%]', 'h-[80%]', 'h-[70%]', 'h-[45%]', 'h-[90%]', 'h-[50%]'].map((h) => (
              <Skeleton key={h} className={cn('flex-1 rounded-md', h)} />
            ))}
          </div>
        </div>
        <div>
          <div className={cn(CARD, 'mb-5 p-5')}>
            <Skeleton className="h-4 w-2/5 rounded-full" />
            <Skeleton className="mt-4 h-3 w-full rounded-full" />
          </div>
          <div className={cn(CARD, 'p-4')}>
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex min-h-14 items-center gap-3">
                <span className="flex-1">
                  <Skeleton className="h-3.5 w-1/2 rounded-full" />
                  <Skeleton className="mt-2 h-3 w-1/3 rounded-full" />
                </span>
                <Skeleton className="h-3.5 w-18 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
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
    <div className="mx-1 mb-8.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-phone-subhead tabular-nums text-text-secondary phone:mb-3.5">
      <span className="phone:basis-full">
        <Emphasised text={t(term ? 'financeHome.collectedTerm' : 'financeHome.collectedYear', { amount: money(amount), billed: money(billed), term: term?.toLocaleLowerCase() })} part={money(amount)} />
      </span>
      <span
        role="progressbar"
        aria-label={t('financeHome.collectedBar')}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="block h-2 min-w-24 max-w-55 flex-1 overflow-hidden rounded-full bg-[rgb(var(--track))] phone:max-w-none"
      >
        <span className="block h-full rounded-full bg-text-secondary" style={{ width: `${percent}%` }} />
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

/** A list under its heading and one link (kit `.f-gh` over `.ef-group`). */
function Group({ id, title, link, children }: { id: string; title: ReactNode; link?: { label: ReactNode; href: string; onSelect: () => void }; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-5">
      <div className="mb-2 flex items-center gap-3">
        <h2 id={id} className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-normal">{title}</h2>
        {link && (
          <a className={cn('ml-auto inline-flex min-h-6 items-center text-sm font-medium leading-4.5 text-tint no-underline', focusRing)} href={link.href} onClick={follow(link.onSelect)}>
            {link.label}
          </a>
        )}
      </div>
      {children}
    </section>
  )
}

function CallFirst({ families, money, onAll, onReports }: { families: LateFamily[]; money: (n: number) => string; onAll: () => void; onReports: () => void }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`financeHome.${key}`, vals(o))
  return (
    <Group id="call-first" title={k('callFirst')} link={{ label: k('all', { count: families.length }), href: '/finance/accounts?chip=late', onSelect: onAll }}>
      <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">
        {families.slice(0, CALL_FIRST).map((f) => (
          <div key={f.key} className={'flex min-h-14 items-center gap-3 bg-background-secondary py-2 pl-4 pr-3.5'}>
            <Avatar name={f.guardian ?? f.child} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-base font-medium leading-5.5">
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
              <a href={`tel:${f.phone.replace(/[^+\d]/g, '')}`} aria-label={k('call', { name: f.guardian ?? f.child })} className={cn('relative grid h-9 w-9 flex-none place-items-center rounded-full bg-tint-soft text-tint-ink after:absolute after:-inset-1 after:content-[""]', focusRing)}>
                <Phone aria-hidden="true" className="h-4.5 w-4.5" />
              </a>
            )}
          </div>
        ))}
      </div>
      <p className="mx-1 mb-0 mt-2 text-phone-footnote leading-5.5 text-text-secondary">{k('longestFirst')}{' '}
        <a className={cn('text-sm font-medium leading-5.5 text-tint no-underline', focusRing)} href={`/finance${REPORTS}`} onClick={follow(onReports)}>{k('monthByMonth')}</a>
      </p>
    </Group>
  )
}

function Owed({ owed, previous, money, onOpen }: { owed: Extract<NonNullable<FinanceHome['owed']>, { ok: true }>; previous?: number; money: (n: number) => string; onOpen: () => void }) {
  const { t } = useTranslation('payments')
  const ages = [
    { key: 'notDue', amount: owed.notDue.amount, color: 'bg-state-neutral-mark' },
    { key: 'late30', amount: owed.lateAges['1-30'].amount, color: 'bg-state-warning-mark' },
    { key: 'late60', amount: owed.lateAges['31-60'].amount, color: 'bg-[color-mix(in_srgb,rgb(var(--state-danger-mark))_60%,rgb(var(--background-secondary)))]' },
    { key: 'over60', amount: owed.lateAges['60+'].amount, color: 'bg-state-danger-mark' },
  ]
  const label = (key: string) => t(`financeHome.age.${key}`)
  return (
    <section aria-labelledby="owed" className={cn(CARD, 'mb-10.5 p-5 phone:mb-5.5')}>
      <h3 id="owed" className="m-0 text-lg font-semibold leading-6.5 tracking-normal"><Figure name="owed" value={owed.owed}>{t('financeHome.stillToCome', { amount: money(owed.owed) })}</Figure></h3>
      <div role="img" aria-label={ages.map((a) => `${label(a.key)} ${money(a.amount)}`).join(', ')} className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--track))]">
        {ages.filter((a) => a.amount > 0).map((a) => <span key={a.key} className={cn('block h-full', a.color)} style={{ flexGrow: a.amount, flexBasis: 0 }} />)}
      </div>
      <div className="mt-3.5 flex flex-col items-stretch gap-2">
        {ages.map((a) => (
            <button key={a.key} type="button" onClick={onOpen} className={cn('relative inline-flex min-h-6 items-center gap-1.5 rounded-md py-0.5 text-left text-phone-footnote leading-5.5 text-text-secondary touch:after:absolute touch:after:-inset-y-1 touch:after:inset-x-0 touch:after:content-[""]', focusRing)}>
              <span aria-hidden="true" className={cn('h-2.5 w-2.5 flex-none rounded-[3px]', a.color)} />
              {label(a.key)}{' '}
              <b className="font-semibold tabular-nums text-text-primary">{money(a.amount)}</b>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5" />
            </button>
        ))}
      </div>
      {previous ? <p className="m-0 mt-2 text-phone-footnote leading-5.5 text-text-secondary">{t('financeHome.previousDues', { amount: money(previous) })}</p> : null}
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
      <Button variant="filled" className="phone:text-base phone:leading-5.5" aria-disabled={!online || undefined} aria-describedby={online ? undefined : SEND_HINT} onClick={() => online && setAsking(true)}>
        <Send aria-hidden="true" />
        {k('sendReminders', { count: families })}
      </Button>
      {!online && <span id={SEND_HINT} className="mt-2 block text-phone-footnote leading-4.5 text-text-secondary">{k('sendHint')}</span>}
      <ConfirmSheet
        open={asking}
        presentation="auto"
        title={k('confirmTitle', { count: families })}
        body={k('confirmBody', { count: studentIds.length })}
        confirmLabel={k('sendReminders', { count: families })}
        busy={send.isPending}
        // A send tapped offline would wait and go by itself on reconnect.
        confirmDisabled={!online}
        progress={online ? undefined : k('sendNeedsConnection')}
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

