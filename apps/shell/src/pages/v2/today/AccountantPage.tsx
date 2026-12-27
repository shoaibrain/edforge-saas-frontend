/**
 * An accountant's Today (design: shell/today/today.html, persona accountant):
 * the counter, what was collected and what is late, what needs them, their
 * drawer and this morning's payments. It reads money only, never a student's record.
 */
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Banknote, CircleCheck, FileText, Lock, Receipt, Search, Undo2 } from 'lucide-react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useFinanceFlag, usePermissionCheck } from '@edforge/abac'
import { Avatar, ConfirmSheet, ErrorState, OfflineBanner, OverviewNeeds, OverviewPair, OverviewPill, OverviewSection, OverviewTask, Skeleton, SkeletonRow, buttonVariants, cn, type NeedRow, useOnlineStatus } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime, localDigits, schoolToday, weekdayName } from '@edforge/date-utils'
import { Trans, useTranslation } from '@edforge/i18n'
import { useWholeMoney } from '../../../components/home/phone/hooks'
import { useAuthStore } from '../../../stores/auth.store'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { PageTitle } from '../PageTitle'
import { drawerOf, methodOf, hasTime } from './model/accountant-today'
import { paymentsTaken } from './model/leader-page'
import { clock } from './model/words'
import { useAccountantToday } from './useAccountantToday'
import { dayIn } from './useReceiptsToday'
import { useSchoolClock } from './useSchoolClock'
import { useTermName } from './useTermName'

type Href = (target: string, params?: Readonly<Record<string, string>>) => string | null

const LATEST = 3

const tile = (icon: ReactNode) => <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-finance-soft text-area-finance-ink">{icon}</span>

function useStamps(timeZone: string | undefined, language: string) {
  return useMemo(() => {
    const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })
    return {
      dayOf: dayIn(timeZone),
      timeOf: (iso: string) => (language.startsWith('ne') ? formatSchoolTime(iso, { timeZone, language }) : clock(time.format(new Date(iso)))),
    }
  }, [timeZone, language])
}

function Counter({ counter, accounts }: { counter: string; accounts: string | null }) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const find = (e: FormEvent) => {
    e.preventDefault()
    if (accounts) void navigate({ to: accounts, search: { q: q.trim() || undefined } })
  }
  return (
    <OverviewTask
      eyebrow={<><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-[7px] bg-area-finance-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2"><Banknote /></span>{t('accountantToday.counter')}</>}
      title={t('accountantToday.find')}
      extra={accounts && (
        <form role="search" onSubmit={find} className="mt-3 max-w-105">
          <label className="flex h-10 items-center gap-2 rounded-[var(--radius-md)] bg-background-tertiary px-3 text-text-secondary focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-tint">
            <Search aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
            <PlainInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('accountantToday.findHint')} aria-label={t('accountantToday.find')} className="h-full min-w-0 flex-1 p-0 text-phone-subhead text-text-primary outline-none" />
          </label>
        </form>
      )}
      action={<a className={cn(buttonVariants({ variant: 'filled' }), 'no-underline touch:text-base phone:text-base')} href={counter}>{t('accountantToday.takePayment')}</a>}
    />
  )
}

function Loading() {
  const { t } = useTranslation('portal')
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{t('accountantToday.loading')}</p>
      <Skeleton className="mb-4.5 h-40 rounded-2xl" />
      <Skeleton className="mb-5.5 h-5 w-96 max-w-full rounded-full" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

export function AccountantPage({ schoolId, href }: { schoolId: string; href: Href }) {
  const { date } = useHomeGreeting()
  useFramePage()
  const { t, i18n } = useTranslation('portal')
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  const now = useSchoolClock(zone)
  const term = useTermName(schoolId, today)
  const money = useWholeMoney()
  const { dayOf, timeOf } = useStamps(zone, i18n.language)
  const check = usePermissionCheck()
  const canMoney = check({ action: 'view', resource: 'billing', schoolId })
  const userId = useAuthStore((s) => s.user?.id)
  const drawerCloses = useFinanceFlag('finS6Contracts')
  const navigate = useNavigate()
  const read = useAccountantToday(schoolId, today, dayOf, canMoney)
  // Search's "Send receipts" opens this page already asking.
  const fromSearch = useRouterState({ select: (s) => (s.location.search as { receipts?: string }).receipts === 'send' })
  const [asked, setAsking] = useState(false)
  const asking = asked || fromSearch
  const closeAsking = () => {
    setAsking(false)
    if (fromSearch) void navigate({ to: '/home', replace: true })
  }
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && read.till.data) readAt.current = now

  const n = (value: number) => localDigits(String(value), i18n.language)
  const names = (list: readonly string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')}${t('familyToday.and')}${list[list.length - 1]}` : list[0] ?? '')
  const to = { counter: href('counter'), accounts: href('accounts'), payments: href('payments'), late: href('accounts/by-bill#late') ?? (href('accounts') ? '/finance/invoices?late=true' : null) }

  const till = read.till.data
  // The summary's total also counts voided, failed and waiting payments, which took no money.
  const paidCount = till ? paymentsTaken(till) : 0
  const late = read.late
  const lateCount = late.count.state === 'known' ? late.count.value : null
  const lateAmount = late.amount.state === 'known' ? late.amount.value : null

  const needs: NeedRow[] = []
  if (read.unsent) {
    const count = read.unsent.ids.length
    const label = t('accountantToday.sendReceipts', { count, n: n(count) })
    needs.push({
      key: 'receipts', tile: tile(<Receipt />), title: t('accountantToday.needReceipt', { count, n: n(count) }),
      sub: t('accountantToday.needReceiptSub', { names: names(read.unsent.names.slice(0, 2)), amount: money(read.unsent.total) }),
      action: <OverviewPill onSelect={() => setAsking(true)}>{label}</OverviewPill>,
      open: to.payments ? { href: to.payments, label, onSelect: () => setAsking(true) } : undefined,
    })
  }
  if (lateCount && lateAmount !== null) {
    const label = t('accountantToday.seeLate', { count: lateCount, n: n(lateCount) })
    needs.push({
      key: 'late', tile: tile(<FileText />), title: t('accountantToday.lateTitle', { count: lateCount, n: n(lateCount) }),
      sub: read.daysLate ? t('accountantToday.lateUpTo', { amount: money(lateAmount), n: n(read.daysLate) }) : money(lateAmount), subTone: 'warning',
      action: to.late && <OverviewPill href={to.late}>{label}</OverviewPill>,
      open: to.late ? { href: to.late, label } : undefined,
    })
  }
  if (read.waiting.length) {
    const first = read.waiting[0]
    const asked = dayOf(first.createdAt)
    const label = t('accountantToday.seeRefund', { count: read.waiting.length })
    needs.push({
      key: 'refunds', tile: tile(<Undo2 />), title: t('accountantToday.refundWaits', { count: read.waiting.length, n: n(read.waiting.length) }),
      sub: [
        read.refundedFor?.split(',')[0],
        t('accountantToday.refundWhy', { reason: first.reason, amount: money(first.amount) }),
        first.requestedBy === userId && asked < today ? t('accountantToday.youAsked', { day: weekdayName(new Date(`${asked}T00:00:00Z`).getUTCDay(), i18n.language) }) : undefined,
      ].filter(Boolean).join(' · '),
      action: to.payments && <OverviewPill href={to.payments}>{label}</OverviewPill>,
      open: to.payments ? { href: to.payments, label } : undefined,
    })
  }

  const drawer = drawerOf(read.taken)
  const rows = read.taken.slice(0, LATEST).map((p) => {
    const method = methodOf(p.gateway)
    const unsent = read.unsent?.ids.includes(p.id)
    return {
      key: p.id, round: true, lead: <Avatar name={p.studentName?.split(',')[0] ?? ''} personKind="student" />, title: p.studentName ?? '',
      sub: [t(`accountantToday.method.${method}`), hasTime(p.paidAt) ? timeOf(p.paidAt) : undefined, unsent ? t('accountantToday.notSent') : undefined].filter(Boolean).join(' · '),
      subTone: unsent ? ('warning' as const) : undefined,
      value: money(p.amount), strong: true,
      href: href('receipt', { paymentId: p.id }) ?? undefined,
    }
  })

  const unread = read.needs.failed.length ? (
    <ErrorState size="inline" title={t('accountantToday.needsFailed', { parts: names(read.needs.failed.map((part) => t(`accountantToday.part.${part}`))) })} onRetry={read.needs.retry} />
  ) : null

  const failed = read.till.isError || read.payments.isError
  const retry = () => { void read.till.refetch(); void read.payments.refetch() }
  const loading = (!till && !read.till.isError) || read.payments.isLoading

  return (
    <>
      <PageTitle today title={t('familyToday.title')} line={term ? <>{date} <span className="text-text-tertiary">· {term}</span></> : date} />
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} limits className="mb-5" />
      </div>
      {loading ? <Loading /> : (
        <>
          {to.counter && <Counter counter={to.counter} accounts={to.accounts} />}
          {till && (
            <p className="mb-5.5 mt-0 text-phone-subhead leading-5.5 text-text-secondary [&_b]:font-semibold [&_b]:tabular-nums [&_b]:text-text-primary">
              <Trans
                t={t}
                i18nKey="accountantToday.collected"
                count={paidCount}
                values={{ amount: money(till.netCollected), n: n(paidCount), time: clock(now) }}
                components={{ b: <b /> }}
              />
              {lateAmount ? <> · <Trans t={t} i18nKey="accountantToday.stillLate" values={{ amount: money(lateAmount) }} components={{ b: <b /> }} /></> : null}
            </p>
          )}
          <OverviewPair wide={0}>
            {unread ? (
              <div className="flex min-w-0 flex-col gap-4.5">
                {needs.length > 0 && <OverviewNeeds title={t('accountantToday.needsYou')} rows={needs} />}
                {unread}
              </div>
            ) : needs.length ? (
              <OverviewNeeds title={t('accountantToday.needsYou')} rows={needs} />
            ) : read.needs.waiting ? (
              <Skeleton className="h-13 rounded-2xl" />
            ) : !read.needs.clear ? (
              <div />
            ) : (
              <p className="m-0 flex items-center gap-2.5 rounded-2xl border-[0.5px] border-dashed border-separator px-4 py-3.5 text-sm leading-5 text-text-secondary">
                <CircleCheck aria-hidden="true" className="h-4.5 w-4.5 flex-none text-state-success-fg" />
                {t('accountantToday.nothing')}
              </p>
            )}
            {till && (
              <section aria-labelledby="drawer" className="flex flex-col items-start gap-0.5 rounded-2xl border-[0.5px] border-separator bg-background-secondary px-4.5 pb-3 pt-4">
                <h2 id="drawer" className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{t('accountantToday.drawer')}</h2>
                <p
                  className={
                    /* allow-arbitrary-spacing: the drawer's figure, kit/shell.css .dr-fig (28px) */
                    'ef-display m-0 mt-1.5 text-[28px] font-[650] leading-8 tracking-[-0.02em] tabular-nums text-text-primary'
                  }
                >{money(till.netCollected)}</p>
                <p className="m-0 mb-1.5 mt-0.5 text-phone-footnote leading-4.5 text-text-secondary">
                  {[
                    t('accountantToday.inPayments', { count: paidCount, n: n(paidCount) }),
                    drawer.by.length ? drawer.by.map((b) => t(`accountantToday.by.${b.method}`, { n: n(b.count) })).join(', ') : undefined,
                    drawer.since ? t('accountantToday.since', { time: timeOf(drawer.since) }) : undefined,
                  ].filter(Boolean).join(' · ')}
                </p>
                {drawerCloses && to.payments && (
                  <button type="button" className={cn(buttonVariants({ variant: 'plain' }), '-ml-3 gap-2 touch:text-base phone:text-base [&_svg]:h-5 [&_svg]:w-5')} onClick={() => void navigate({ to: to.payments! })}>
                    <Lock aria-hidden="true" className="h-5 w-5" />
                    {t('accountantToday.closeDrawer')}
                  </button>
                )}
              </section>
            )}
          </OverviewPair>
          <OverviewSection
            title={t('accountantToday.payments')}
            summary={!failed && till && rows.length ? t('accountantToday.latest', { count: rows.length, n: n(rows.length), total: n(paidCount), time: clock(now) }) : undefined}
            rows={failed ? [] : rows}
            error={failed ? <ErrorState size="inline" title={t('accountantToday.paymentsFailed')} onRetry={retry} /> : undefined}
            foot={!failed && till && to.payments ? { text: t('accountantToday.morning', { count: paidCount, n: n(paidCount), amount: money(till.netCollected) }), label: t('accountantToday.seeAll'), href: to.payments } : undefined}
          />
          {read.unsent && (
            <ConfirmSheet
              open={asking}
              presentation="auto"
              title={t('accountantToday.needReceipt', { count: read.unsent.ids.length, n: n(read.unsent.ids.length) })}
              body={t('accountantToday.receiptBody', { names: names(read.unsent.names), amount: money(read.unsent.total) })}
              confirmLabel={t('accountantToday.sendReceipts', { count: read.unsent.ids.length, n: n(read.unsent.ids.length) })}
              busy={read.send.isPending}
              error={read.send.isError ? t('accountantToday.sendFailed') : undefined}
              onCancel={() => { read.send.reset(); closeAsking() }}
              onConfirm={() => read.send.mutate((read.unsent?.ids ?? []).map((id) => ({ kind: 'receipt' as const, id })), {
                onSuccess: (results) => { if (results.every((r) => r.status === 'sent' || r.status === 'already_sent')) closeAsking() },
              })}
            />
          )}
        </>
      )}
    </>
  )
}
