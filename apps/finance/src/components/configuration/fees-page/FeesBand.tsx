/**
 * The Fee structures band: what a year at school costs in each grade (a grade
 * filters the list), what these fees billed this year by type, and the
 * tidy-up flags (copies of one fee, grades with no tuition, test records).
 * What the fees billed is the server's usage summary; without it the section
 * shows no figure.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Flag, PulseBand, PulseSection, cn } from '@edforge/ui'
import type { FeesSearch } from '../../../lib/finance'
import { GROUP_TONE, type FeeFlag, type FeesView } from './fees-view'

export function FeesBand({ view, search, head, money, short, gradeLabel, loading, onGrade, onFlag }: {
  view: FeesView
  search: FeesSearch
  head: ReactNode
  money: (n: number) => string
  short: (n: number) => string
  gradeLabel: (g: string) => string
  loading: boolean
  onGrade: (g: string) => void
  onFlag: (f: FeeFlag) => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const b = view.band
  const top = Math.max(1, ...b.cost.map((c) => c.total))
  const upright = b.cost.length > 12
  const picked = b.cost.find((c) => c.grade === search.grade)
  const paidPct = b.billed > 0 ? Math.round((b.paid / b.billed) * 100) : 0
  const known = !loading && b.known
  const shares = known ? b.byGroup.filter((g) => g.billed > 0) : []
  const flags: { id: FeeFlag; tone: 'gold' | 'red' | 'blue'; count: number; label: string }[] = loading
    ? []
    : [
        { id: 'copies' as const, tone: 'gold' as const, count: view.flags.copies, label: k('flags.copies', { count: view.flags.copies }) },
        { id: 'no_tuition' as const, tone: 'red' as const, count: view.flags.noTuition.length, label: view.flags.noTuition.length > 3 ? k('flags.noTuitionMore', { grades: view.flags.noTuition.slice(0, 3).map(gradeLabel).join(', '), count: view.flags.noTuition.length - 3 }) : k('flags.noTuition', { grades: view.flags.noTuition.map(gradeLabel).join(', ') }) },
        { id: 'test' as const, tone: 'blue' as const, count: view.flags.test, label: k('flags.test') },
      ].filter((f) => f.count > 0)
  return (
    <PulseBand label={k('band')} head={head} stack>
      <PulseSection
        tone="gold"
        label={k('cost.label')}
        value={loading ? '—' : b.high > 0 ? (b.low === b.high ? money(b.high) : `${money(b.low)} – ${money(b.high)}`) : '—'}
        unit={k('cost.unit')}
        caption={loading ? undefined : picked ? k('cost.picked', { grade: gradeLabel(picked.grade), amount: money(picked.total) }) : k('cost.caption')}
      >
        <div role="group" aria-label={k('cost.grades')} className="flex h-24 items-end gap-1">
          {b.cost.map((c) => {
            const on = search.grade === c.grade
            const h = (v: number) => `${Math.max(0, (v / top) * 68)}px`
            const label = c.tuition > 0 ? k('cost.bar', { grade: gradeLabel(c.grade), amount: money(c.total) }) : k('cost.barNoTuition', { grade: gradeLabel(c.grade), amount: money(c.total) })
            return (
              <button
                key={c.grade}
                type="button"
                aria-pressed={on}
                aria-label={label}
                title={label}
                onClick={() => onGrade(c.grade)}
                className={cn('flex h-full min-w-0 flex-1 flex-col items-stretch justify-end gap-1 rounded-md p-0.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', on ? 'bg-[rgb(var(--state-warning-bg))]' : 'hover:bg-[rgb(var(--background-tertiary)/0.6)]')}
              >
                {c.tuition > 0 ? (
                  <span className="flex flex-col-reverse overflow-hidden rounded-t" aria-hidden="true">
                    <i className="block bg-[rgb(var(--tint))]" style={{ height: h(c.tuition) }} />
                    <i className="block bg-[rgb(var(--state-warning-mark))]" style={{ height: h(c.exam) }} />
                    <i className="block bg-[rgb(var(--state-warning-mark))]" style={{ height: h(c.other) }} />
                  </span>
                ) : (
                  <span className="block h-2.5 rounded border border-dashed border-[rgb(var(--action-danger-bg))]" aria-hidden="true" />
                )}
                <span
                  className={cn('mx-auto whitespace-nowrap text-xs font-semibold leading-none', on ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}
                  // allow-presentation-style: more grades than fit side by side read top to bottom instead of being cut
                  style={upright ? { writingMode: 'vertical-rl', transform: 'rotate(180deg)' } : undefined}
                >{c.grade}</span>
              </button>
            )
          })}
        </div>
        <span className="flex flex-wrap gap-x-3 text-xs text-[rgb(var(--text-secondary))]">
          <Key tone="bg-[rgb(var(--tint))]">{k('groups.tuition')}</Key>
          <Key tone="bg-[rgb(var(--state-warning-mark))]">{k('groups.exam')}</Key>
          <Key tone="bg-[rgb(var(--state-warning-mark))]">{k('groups.other')}</Key>
        </span>
      </PulseSection>
      <PulseSection
        tone="teal"
        label={k('billed.label')}
        value={known ? money(b.billed) : '—'}
        unit={known ? k('billed.unit', { pct: paidPct }) : undefined}
        caption={loading ? undefined : k('billed.caption', { inUse: b.inUse, changed: b.changed, enrolment: b.onEnrolment })}
      >
        <span role="img" aria-label={shares.map((g) => `${k(`groups.${g.group}`)} ${money(g.billed)}`).join(', ')} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
          {shares.map((g) => <span key={g.group} className={cn('block h-full', GROUP_TONE[g.group])} style={{ flexGrow: g.billed, flexBasis: 0 }} />)}
        </span>
        <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
          {shares.map((g) => <Key key={g.group} tone={GROUP_TONE[g.group]}>{k(`groups.${g.group}`)} {b.billed > 0 ? Math.round((g.billed / b.billed) * 100) : 0}% · {short(g.billed)}</Key>)}
        </span>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('billed.scope')}</span>
        {known && <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('billed.estimate')}</span>}
      </PulseSection>
      <PulseSection tone="orange" label={k('flags.label')} caption={loading ? undefined : flags.length ? k('flags.caption') : k('flags.none')}>
        <span className="flex flex-col items-start gap-2" role="group" aria-label={k('flags.label')}>
          {flags.map((f) => <Flag key={f.id} tone={f.tone} count={f.count} label={f.label} pressed={search.flag === f.id} onClick={() => onFlag(f.id)} />)}
        </span>
      </PulseSection>
    </PulseBand>
  )
}

function Key({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className={cn('inline-block h-2 w-2 rounded-sm', tone)} aria-hidden="true" />
      {children}
    </span>
  )
}
