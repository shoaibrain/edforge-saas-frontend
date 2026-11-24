/**
 * The Overview's working cards under the band: what needs the school now,
 * the grades with the most late money, and billed against paid by fee.
 */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle, CalendarPlus, Copy, FileClock, Handshake, ReceiptText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { GROUP_TONE } from '../configuration/fees-page/fees-view'
import type { FeeGroupFigures } from '../../lib/finance'
import type { Need, NeedId } from './needs-you'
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

const NEED: Record<NeedId, { icon: typeof AlertCircle; tone: string; to: string; search?: Record<string, string> }> = {
  late: { icon: AlertCircle, tone: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]', to: '/accounts', search: { chip: 'late' } },
  drafts: { icon: FileClock, tone: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]', to: '/invoices', search: { flag: 'drafts' } },
  unbilled: { icon: ReceiptText, tone: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]', to: '/invoices/generate' },
  twice: { icon: Copy, tone: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', to: '/invoices/repeats' },
  agreements: { icon: Handshake, tone: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]', to: '/agreements', search: { flag: 'behind' } },
  nextYear: { icon: CalendarPlus, tone: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', to: '/configuration/fee-structures' },
}

export function NeedsYou({ needs, money, loading }: { needs: readonly Need[]; money: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.needs.${key}`, vals(o))
  return (
    <Card title={k('title')} sub={loading ? undefined : needs.length ? k('sub') : undefined}>
      {loading ? (
        <p role="status" className="px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
      ) : needs.length === 0 ? (
        <p className="px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--border-secondary))]">
          {needs.map((n) => {
            const d = NEED[n.id]
            const Icon = d.icon
            const search = n.id === 'nextYear' || (n.id === 'twice' && n.extra?.yearId) ? { year: String(n.extra?.yearId ?? '') } : n.id === 'unbilled' ? { period: `m:${n.extra?.month}` } : d.search
            return (
              <li key={n.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-3">
                <span className={cn('grid h-9 w-9 place-items-center rounded-xl', d.tone)} aria-hidden="true"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0">
                  <b className="block text-sm text-[rgb(var(--text-primary))]">
                    {k(`${n.id}.title`, { count: n.count, ...n.extra })}
                    {n.estimate && <span className="ml-2 rounded border border-dashed border-[rgb(var(--border-primary))] px-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">{k('estimate')}</span>}
                  </b>
                  <span className="block text-xs text-[rgb(var(--text-secondary))]">{k(n.id === 'late' && Number(n.extra?.previousCount) > 0 ? 'late.subPrev' : `${n.id}.sub`, { count: n.count, ...n.extra, previous: n.extra?.previous ? money(Number(n.extra.previous)) : '' })}</span>
                </span>
                <span className="whitespace-nowrap text-right text-sm font-bold tabular-nums text-[rgb(var(--text-primary))]">{n.money > 0 ? n.estimate ? `≈ ${money(Math.round(n.money))}` : money(n.money) : ''}</span>
                <Link to={d.to} search={search} className="inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-[rgb(var(--background-primary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
                  {k(`${n.id}.go`, n.extra)}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

export function LateByGrade({ rows, more, money, short, gradeLabel, loading }: { rows: readonly { grade: string; owed: number; late: number }[]; more: number; money: (n: number) => string; short: (n: number) => string; gradeLabel: (g: string) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.grades.${key}`, vals(o))
  const top = Math.max(1, ...rows.map((g) => g.owed))
  return (
    <Card title={k('title')} sub={more > 0 ? k('more', { count: more }) : undefined} link={<Link to="/accounts" className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('all')}</Link>}>
      <div className="flex flex-col gap-2.5 px-4 py-4">
        {loading ? <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : rows.length === 0 ? <p className="text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p> : rows.map((g) => (
          <Link key={g.grade} to="/accounts" search={{ grade: g.grade, chip: 'late' }} className="grid grid-cols-[5.5rem_minmax(0,1fr)_6rem] items-center gap-3 rounded-md px-1 py-0.5 text-sm hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]" aria-label={k('aria', { grade: gradeLabel(g.grade), late: money(g.late), owed: money(g.owed) })}>
            <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{gradeLabel(g.grade)}</span>
            <span className="flex h-2.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
              <span className="block h-full bg-[rgb(var(--crayon-orange))]" style={{ width: `${(g.late / top) * 100}%` }} />
              <span className="block h-full bg-[rgb(var(--crayon-gold)/0.55)]" style={{ width: `${((g.owed - g.late) / top) * 100}%` }} />
            </span>
            <span className="text-right tabular-nums"><b className="text-[rgb(var(--text-primary))]">{short(g.late)}</b><span className="block text-xs text-[rgb(var(--text-tertiary))]">{k('of', { owed: short(g.owed) })}</span></span>
          </Link>
        ))}
        <span className="flex gap-3 text-xs text-[rgb(var(--text-secondary))]">
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-sm bg-[rgb(var(--crayon-orange))]" aria-hidden="true" />{k('late')}</span>
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-sm bg-[rgb(var(--crayon-gold)/0.55)]" aria-hidden="true" />{k('notLate')}</span>
        </span>
      </div>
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
