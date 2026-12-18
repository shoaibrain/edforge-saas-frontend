/**
 * The Finance overview's blocks (F-3, review screen finance-overview-home):
 * who to chase today, and what is in the drawer right now.
 *
 * - LeadCard: the families more than 30 days late, with the way to remind
 *   them. There is no bulk reminder on the server, so the button opens the
 *   late accounts, where each family is reminded in turn.
 * - CollectedLine: one sentence on the year's money, with a neutral meter.
 * - Jobs: Take payment, Bill students.
 * - Drawer: today's money at the counter; the accountant's own drawer.
 * - FamiliesToCall: the guardian, the phone as a call link, what is late and
 *   how long, longest late first.
 * - AgeingCard: what is still to come in, by how late.
 * - ReceivedToday: today's latest payments, each opening its receipt.
 * - SetUpCard: a school that has billed nothing yet.
 *
 * Only lateness carries a status colour, always with its words.
 */
import type { MouseEvent, ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BarChart3, Banknote, ChevronRight, Phone, ReceiptText, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime } from '@edforge/date-utils'
import { Button, GroupedList, GroupedListSkeleton, ListRow, RowInitials, Skeleton, buttonVariants, cn, focusRing, useIsPhone, useMediaQuery } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { lateWord, methodName } from '../../lib/finance-words'
import { paymentMoment } from '../../lib/finance'
import { CALL_ROWS, telHref, type AgeKey } from './overview-view'
import { LATEST_PAYMENTS, type FinanceOverview } from './useFinanceOverview'

type Search = Record<string, string | true>

/** A link inside Finance: a real href, opened in place by the router unless a modifier asks for a new tab. */
export function useGo() {
  const navigate = useNavigate()
  return (to: string, search?: Search) => {
    const query = search ? `?${new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)])).toString()}` : ''
    return {
      href: `/finance${to === '/' ? '' : to}${query}`,
      onClick: (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        void navigate({ to, search: (search ?? {}) as never })
      },
    }
  }
}

function useHomeText() {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  return { t, i18n, num, k: (key: string, o?: Record<string, unknown>) => t(`overviewPage.home.${key}`, vals(o)) }
}

const LINK = cn('rounded text-sm font-medium text-[rgb(var(--tint))] no-underline hover:underline', focusRing)
const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] p-5'
const SECTION_HEAD = 'mb-2 flex items-baseline justify-between gap-3 px-1'
const SECTION_TITLE = 'title-2 m-0 text-[rgb(var(--text-primary))]'

const ACCOUNTS_LATE: Search = { chip: 'late' }
const PAYMENTS_TODAY: Search = { view: 'today' }

export function LeadCard({ data }: { data: FinanceOverview }) {
  const { k } = useHomeText()
  const go = useGo()
  const lead = data.lead
  if (!lead) return null
  const money = data.currency.formatWhole
  const late = lead.families === null ? lead.amount > 0 : lead.families > 0
  return (
    <section aria-labelledby="ov-lead" className={cn(CARD, 'shadow-[var(--shadow-raised)]')}>
      <p className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('needsYou')}</p>
      <h2 id="ov-lead" className="title-2 m-0 mt-2.5 text-phone-title3 leading-7 text-[rgb(var(--text-primary))]">
        {!late ? k('lead.none') : lead.families === null ? k('lead.amountTitle', { amount: money(lead.amount) }) : k('lead.title', { count: lead.families })}
      </h2>
      {late && (
        <>
          <p className="m-0 mt-1 text-phone-subhead text-[rgb(var(--text-secondary))]" data-clarity-mask="true">
            {lead.families === null ? k('lead.amountBody') : k('lead.body', { amount: money(lead.amount) })}
          </p>
          <a {...go('/accounts', ACCOUNTS_LATE)} className={cn(buttonVariants({ variant: 'primary' }), 'mt-4 no-underline max-md:h-11 max-md:w-full')}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {lead.families === null ? k('lead.open') : k('lead.action', { count: lead.families })}
          </a>
        </>
      )}
    </section>
  )
}

const MARK = '\u0000'

export function CollectedLine({ data }: { data: FinanceOverview }) {
  const { k } = useHomeText()
  const owed = data.owed
  if (!owed?.ok || owed.paidSoFar.billed <= 0) return null
  const { collected, billed } = owed.paidSoFar
  const money = data.currency.formatWhole
  const pct = Math.round((collected / billed) * 100)
  const year = data.yearLabel ?? ''
  // The collected figure is bold inside the sentence, wherever the language puts it.
  const [before, after = ''] = k('facts.line', { collected: MARK, billed: money(billed), year }).split(MARK)
  return (
    <div className="mx-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-phone-subhead tabular-nums text-[rgb(var(--text-secondary))] md:flex-nowrap" data-clarity-mask="true">
      <span className="max-md:basis-full">
        {before}
        <b className="font-semibold text-[rgb(var(--text-primary))]">{money(collected)}</b>
        {after}
      </span>
      <span
        role="progressbar"
        aria-label={k('facts.meter', { year })}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 flex-1 overflow-hidden rounded-full bg-[rgb(var(--track))] md:max-w-55"
      >
        <i className="block h-full rounded-full bg-[rgb(var(--text-secondary))]" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      </span>
      <b className="font-semibold text-[rgb(var(--text-primary))]">{k('facts.percent', { percent: pct })}</b>
    </div>
  )
}

const JOB = cn(
  'inline-flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] pl-3.5 pr-4 text-phone-subhead font-medium text-[rgb(var(--text-primary))] no-underline transition-colors hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))] max-md:h-11',
  focusRing,
)

/** A touch screen without hover (an iPad): the page draws the phone's head, so Reports sits with the jobs. */
const TOUCH_QUERY = '(hover: none) and (pointer: coarse)'

export function Jobs() {
  const { k } = useHomeText()
  const go = useGo()
  const touch = useMediaQuery(TOUCH_QUERY)
  const reportsHere = useIsPhone() || touch
  return (
    <nav aria-label={k('jobs.label')} className="flex flex-wrap gap-2">
      <a {...go('/payments/record')} className={JOB}>
        <Banknote className="h-5 w-5" aria-hidden="true" />
        {k('jobs.take')}
      </a>
      <a {...go('/invoices/generate')} className={JOB}>
        <ReceiptText className="h-5 w-5" aria-hidden="true" />
        {k('jobs.bill')}
      </a>
      {reportsHere && (
        <a {...go('/reports')} className={JOB}>
          <BarChart3 className="h-5 w-5" aria-hidden="true" />
          {k('jobs.reports')}
        </a>
      )}
    </nav>
  )
}

export function Drawer({ data }: { data: FinanceOverview }) {
  const { k } = useHomeText()
  const go = useGo()
  const money = data.currency.formatWhole
  // An accountant's drawer holds the payments they took (by `paidBy`); everyone else sees the whole counter.
  const query = data.ownsDrawer ? data.ownDrawerQuery : data.yearSummary
  const failed = query.isError || (!data.ownsDrawer && data.receivedUnknown)
  const figures = data.ownsDrawer
    ? data.ownDrawer && { net: data.ownDrawer.total, count: data.ownDrawer.count, cash: data.ownDrawer.cash, short: data.ownDrawer.short }
    : data.received && { net: data.received.net, count: data.received.count, cash: data.cashToCount, short: false }
  const parts = figures ? [k('drawer.count', { count: figures.count }), ...(figures.cash && figures.cash > 0 ? [k('drawer.cash', { amount: money(figures.cash) })] : [])] : []
  const title = data.ownsDrawer ? k('drawer.mine') : k('drawer.counter')
  return (
    <section aria-labelledby="ov-drawer" className="border-b border-[rgb(var(--separator))] pb-4 pt-0.5">
      <h2 id="ov-drawer" className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
        {title}
      </h2>
      {failed ? (
        <div role="alert" className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[rgb(var(--text-secondary))]">
          {k('drawer.failed')}
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>{k('retry')}</Button>
        </div>
      ) : figures ? (
        <>
          <p className="m-0 text-phone-title3 font-semibold leading-7 tabular-nums text-[rgb(var(--text-primary))]" data-clarity-mask="true">{money(figures.net)}</p>
          <p className="m-0 mb-3 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{parts.join(' · ')}</p>
          {figures.short && <p className="m-0 -mt-2 mb-3 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('drawer.short')}</p>}
        </>
      ) : (
        <div role="status" aria-label={title} className="mb-3 mt-1 flex flex-col gap-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
      )}
      <a {...go('/payments', PAYMENTS_TODAY)} className={LINK}>{k('drawer.see')}</a>
    </section>
  )
}

function SectionHead({ id, title, more }: { id: string; title: ReactNode; more?: ReactNode }) {
  return (
    <div className={SECTION_HEAD}>
      <h2 id={id} className={SECTION_TITLE}>{title}</h2>
      {more}
    </div>
  )
}

export function FamiliesToCall({ data }: { data: FinanceOverview }) {
  const { t, k, num } = useHomeText()
  const go = useGo()
  const money = data.currency.formatWhole
  const query = data.toCallQuery
  const all = data.lead?.families ? k('call.all', { count: data.lead.families }) : k('call.seeAll')
  let body: ReactNode
  if (query.error) {
    body = (
      <div role="alert" className={cn(CARD, 'flex flex-wrap items-center gap-3 text-sm text-[rgb(var(--text-secondary))]')}>
        {k('call.failed')}
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>{k('retry')}</Button>
      </div>
    )
  } else if (query.isLoading) {
    body = <GroupedListSkeleton label={k('call.title')} rows={CALL_ROWS} />
  } else if (data.toCall.length === 0) {
    // Never say nobody is late when the ageing holds late money the accounts don't rank.
    body = <p className={cn(CARD, 'm-0 text-phone-subhead text-[rgb(var(--text-secondary))]')}>{data.noCallRows === 'unranked' ? k('call.unranked') : k('call.none')}</p>
  } else {
    body = (
      <>
        <GroupedList>
          {data.toCall.map((row) => {
            const late = lateWord(row.daysLate, t)
            const who = row.guardian ?? row.student
            return (
              <ListRow
                key={row.accountId}
                leading={<RowInitials name={who} />}
                title={
                  <span data-clarity-mask="true">
                    {who}
                    {row.guardian && <span className="font-normal text-[rgb(var(--text-secondary))]"> {k('call.for', { name: row.student.split(' ')[0] })}</span>}
                  </span>
                }
                subtitle={
                  <span data-clarity-mask="true">
                    {row.phone ? num(row.phone) : k('call.noPhone')}
                    {' · '}
                    <span className={late.tone === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-warning-fg))]'}>
                      {money(row.amount)} · {late.label}
                    </span>
                  </span>
                }
                control={
                  row.phone ? (
                    <a
                      href={telHref(row.phone)}
                      aria-label={k('call.call', { name: who })}
                      className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] max-md:h-11 max-md:w-11', focusRing)}
                    >
                      <Phone className="size-4.5" aria-hidden="true" />
                    </a>
                  ) : undefined
                }
              />
            )
          })}
        </GroupedList>
        <p className="m-0 mx-1 mt-2 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('call.note')}</p>
      </>
    )
  }
  return (
    <section aria-labelledby="ov-call">
      <SectionHead id="ov-call" title={k('call.title')} more={<a {...go('/accounts', ACCOUNTS_LATE)} className={LINK}>{all}</a>} />
      {body}
    </section>
  )
}

const AGE_FILL: Record<AgeKey, string> = {
  notDue: 'bg-[rgb(var(--state-neutral-mark))]',
  late30: 'bg-[rgb(var(--state-warning-mark))]',
  late60: 'bg-[color-mix(in_srgb,rgb(var(--state-danger-mark))_60%,rgb(var(--background-secondary)))]',
  over60: 'bg-[rgb(var(--state-danger-mark))]',
}

const AGE_LINK: Record<AgeKey, [string, Search]> = {
  notDue: ['/invoices', { status: 'issued' }],
  late30: ['/invoices', { status: 'overdue' }],
  late60: ['/accounts', ACCOUNTS_LATE],
  over60: ['/accounts', ACCOUNTS_LATE],
}

export function AgeingCard({ data }: { data: FinanceOverview }) {
  const { k } = useHomeText()
  const go = useGo()
  const ageing = data.ageing
  if (!ageing || ageing.total <= 0) return null
  const money = data.currency.formatWhole
  const shown = ageing.bands.filter((b) => b.amount > 0)
  return (
    <section aria-labelledby="ov-age" className={CARD}>
      <h2 id="ov-age" className={cn(SECTION_TITLE, 'mb-3')} data-clarity-mask="true">{k('age.title', { amount: money(ageing.total) })}</h2>
      <div role="img" aria-label={shown.map((b) => `${k(`age.${b.key}`)} ${money(b.amount)}`).join(', ')} className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--track))]">
        {shown.map((b) => (
          <i key={b.key} className={cn('block h-full', AGE_FILL[b.key])} style={{ width: `${(b.amount / ageing.total) * 100}%` }} />
        ))}
      </div>
      <ul className="m-0 mt-3.5 flex list-none flex-col gap-2 p-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
        {ageing.bands.map((b) => {
          const [to, search] = AGE_LINK[b.key]
          return (
            <li key={b.key}>
              <a {...go(to, search)} className={cn('group inline-flex items-center gap-1.5 rounded-md py-0.5 text-inherit no-underline', focusRing)}>
                <i className={cn('inline-block h-2.5 w-2.5 rounded-sm', AGE_FILL[b.key])} aria-hidden="true" />
                {k(`age.${b.key}`)}
                <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))] group-hover:underline" data-clarity-mask="true">{money(b.amount)}</b>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function ReceivedToday({ data }: { data: FinanceOverview }) {
  const { t, k, i18n } = useHomeText()
  const go = useGo()
  const navigate = useNavigate()
  const money = data.currency.formatWhole
  const { received, yearSummary } = data
  const title = received && received.count > 0 ? k('today.title', { count: received.count, amount: money(received.net) }) : k('today.label')
  let body: ReactNode
  if (yearSummary.isError || data.receivedUnknown) {
    body = (
      <div role="alert" className={cn(CARD, 'flex flex-wrap items-center gap-3 text-sm text-[rgb(var(--text-secondary))]')}>
        {k('today.failed')}
        <Button variant="secondary" size="sm" onClick={() => void yearSummary.refetch()}>{k('retry')}</Button>
      </div>
    )
  } else if (!received) {
    body = <GroupedListSkeleton label={k('today.label')} rows={LATEST_PAYMENTS} />
  } else if (data.latest.length === 0) {
    body = <p className={cn(CARD, 'm-0 text-phone-subhead text-[rgb(var(--text-secondary))]')}>{received.count > 0 ? k('today.count', { count: received.count }) : k('today.none')}</p>
  } else {
    body = (
      <GroupedList>
        {data.latest.map((pay) => {
          const who = data.studentOf(pay)
          const meta = [...(pay.receiptNumber ? [pay.receiptNumber] : []), methodName(pay.gateway, t), formatSchoolTime(paymentMoment({ paidAt: pay.paidAt ?? null, createdAt: pay.createdAt }), { timeZone: data.timeZone, language: i18n.language })]
          return (
            <ListRow
              key={pay.id}
              leading={<RowInitials name={who ?? pay.receiptNumber ?? '—'} src={who ? personPicture('student', pay.targets?.length === 1 ? pay.targets[0]?.studentId : undefined) : undefined} />}
              title={<span data-clarity-mask="true">{who ?? k('today.receipt', { receipt: pay.receiptNumber ?? '' })}</span>}
              subtitle={meta.join(' · ')}
              value={<span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]" data-clarity-mask="true">{money(pay.amount)}</span>}
              accessory="none"
              href={`/finance/payments/${pay.id}/receipt`}
              onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: pay.id } })}
            />
          )
        })}
      </GroupedList>
    )
  }
  return (
    <section aria-labelledby="ov-today">
      <SectionHead id="ov-today" title={<span data-clarity-mask="true">{title}</span>} more={<a {...go('/payments', PAYMENTS_TODAY)} className={LINK}>{k('today.seeAll')}</a>} />
      {body}
    </section>
  )
}

export function SetUpCard({ data }: { data: FinanceOverview }) {
  const { k, num } = useHomeText()
  const go = useGo()
  const steps: Array<[string, string]> = [
    ['charge', '/configuration/fee-structures'],
    ['pay', '/configuration/payment-gateways'],
    ['bill', '/invoices/generate'],
  ]
  return (
    <section aria-labelledby="ov-setup" className={cn(CARD, 'shadow-[var(--shadow-raised)]')}>
      <p className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('setup.eyebrow')}</p>
      <div className="mt-3.5 flex items-start gap-3.5">
        {/* guardrail-allow style/icon-in-tile-head: the approved empty state (overview/home) draws the banknote in a tile */}
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]" aria-hidden="true">
          <Banknote className="h-6 w-6" />
        </span>
        <div>
          <h2 id="ov-setup" className="title-2 m-0 mb-1 text-phone-title3 leading-7 text-[rgb(var(--text-primary))]">{k('setup.title')}</h2>
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{data.canSetUp ? k('setup.canBody') : k('setup.otherBody')}</p>
        </div>
      </div>
      {data.canSetUp && (
        <a {...go('/configuration/fee-structures')} className={cn(buttonVariants({ variant: 'primary' }), 'mb-1.5 mt-4 no-underline max-md:h-11 max-md:w-full')}>
          {k('setup.action')}
        </a>
      )}
      <ol className="m-0 mt-3 list-none p-0">
        {steps.map(([key, to], i) => {
          const inner = (
            <>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-phone-footnote font-bold text-[rgb(var(--text-secondary))]" aria-hidden="true">{num(i + 1)}</span>
              <span>
                <b className="block font-semibold text-[rgb(var(--text-primary))]">{k(`setup.${key}`)}</b>
                <small className="text-phone-footnote text-[rgb(var(--text-secondary))]">{k(`setup.${key}Sub`)}</small>
              </span>
            </>
          )
          return (
            <li key={key} className="border-t border-[rgb(var(--separator))]">
              {data.canSetUp ? (
                <a {...go(to)} className={cn('flex items-center gap-3 rounded-md py-3 text-inherit no-underline', focusRing)}>{inner}</a>
              ) : (
                <div className="flex items-center gap-3 py-3">{inner}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function OverviewSkeleton() {
  const { k } = useHomeText()
  return (
    <div role="status" aria-label={k('loading')} aria-busy="true" className="flex flex-col gap-5">
      <div className={CARD}>
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="mt-3.5 h-6 w-4/5" />
        <Skeleton className="mt-2 h-4 w-3/5" />
        <Skeleton className="mt-4 h-11 w-full md:w-52" />
      </div>
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
