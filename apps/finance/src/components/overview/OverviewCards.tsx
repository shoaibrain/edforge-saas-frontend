/**
 * The Overview's working cards under the band: what needs the school now and
 * billed against paid by fee.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle, CalendarClock, FileClock } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn, encodeFilters } from '@edforge/ui'
import { GROUP_TONE } from '../configuration/fees-page/fees-view'
import type { FeeGroupFigures } from '../../lib/finance'
import type { PhoneNeed, PhoneNeedId } from './needs-you'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'

export function Card({ title, sub, link, children, className }: { title: string; sub?: string; link?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]', className)} aria-label={title}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[rgb(var(--border-secondary))] px-4 py-3">
        <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}</h2>
        {sub && <span className="text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
        {link && <span className="ml-auto text-sm font-semibold">{link}</span>}
      </div>
      {children}
    </section>
  )
}

const NEED_ICON: Record<PhoneNeedId, { icon: typeof AlertCircle; tone: string }> = {
  late30: { icon: AlertCircle, tone: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]' },
  drafts: { icon: FileClock, tone: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]' },
  dueWeek: { icon: CalendarClock, tone: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]' },
}

/**
 * Needs you on the desktop (S4-06): the same lines as the phone, counted
 * only from the year's dashboard summary (`phoneNeedsYou`). Counted accounts
 * open Accounts; counted invoices open Invoices on the chip that lists them,
 * in the year shown.
 */
export function NeedsYou({ needs, year, loading }: { needs: readonly PhoneNeed[]; year?: string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.needs.${key}`, vals(o))
  const p = (key: string, o?: Record<string, unknown>) => t(`overviewPage.portrait.${key}`, vals(o))
  return (
    <Card title={k('title')}>
      {loading ? (
        <p role="status" className="px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
      ) : needs.length === 0 ? (
        <p className="px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--border-secondary))]">
          {needs.map((n) => {
            const d = NEED_ICON[n.id]
            const Icon = d.icon
            const title = n.accounts ? p(n.id === 'late30' ? 'late30Accounts' : 'dueWeekAccounts', { count: n.count }) : p(n.id, { count: n.count })
            const link = n.accounts
              ? { to: '/accounts' }
              : { to: '/invoices', search: { ...(year ? { year } : {}), filters: encodeFilters({ status: [n.id === 'late30' ? 'over30' : 'draft'] }) } }
            return (
              <li key={n.id}>
                <Link {...link} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3 px-4 py-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
                  <span className={cn('grid h-9 w-9 place-items-center rounded-xl', d.tone)} aria-hidden="true"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0">{title}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

export function ByFee({ groups, yearName, short, loading }: { groups: readonly FeeGroupFigures[]; yearName: string; short: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.byFee.${key}`, vals(o))
  const top = Math.max(1, ...groups.map((g) => g.billed))
  return (
    <Card title={k('title', { year: yearName })} sub={k('sub')} link={<Link to="/configuration/fee-structures" className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('link')}</Link>}>
      <div className="flex flex-col gap-2.5 px-4 py-4">
        {loading ? <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : groups.length === 0 ? <p className="text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p> : groups.map((g) => {
          const pct = g.billed > 0 ? Math.round((g.paid / g.billed) * 100) : 0
          return (
            <div key={g.group} className="grid grid-cols-[6.5rem_minmax(0,1fr)_6rem] items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-2 font-semibold text-[rgb(var(--text-primary))]"><i className={cn('inline-block h-2 w-2 rounded-sm', GROUP_TONE[g.group as keyof typeof GROUP_TONE] ?? GROUP_TONE.other)} aria-hidden="true" />{t(`feesPage.groups.${g.group}`)}</span>
              <span role="img" aria-label={k('aria', { paid: short(g.paid), billed: short(g.billed), pct })} className="flex h-2.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
                <span className="block h-full bg-[rgb(var(--crayon-teal))]" style={{ width: `${(g.paid / top) * 100}%` }} />
                <span className="block h-full bg-[rgb(var(--crayon-gold)/0.55)]" style={{ width: `${((g.billed - g.paid) / top) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums"><b className="text-[rgb(var(--text-primary))]">{num(pct)}%</b><span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('of', { paid: short(g.paid), billed: short(g.billed) })}</span></span>
            </div>
          )
        })}
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('estimate')}</span>
      </div>
    </Card>
  )
}
