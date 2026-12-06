/**
 * The Student accounts band: what is owed now by how late, previous dues
 * apart; the grades with the most late money (a grade filters the list; the
 * Grade filter has every grade); and the to-do flags.
 */
import { useTranslation } from '@edforge/i18n'
import { Figure, Flag, PulseBand, PulseSection, StackBar, cn } from '@edforge/ui'
import type { AccountsSearch } from '../../../lib/finance'
import type { AccountFlag, AccountsView } from './accounts-view'

const FLAGS: { id: AccountFlag; tone: 'red' | 'violet' | 'orange' }[] = [
  { id: 'over60', tone: 'red' },
  { id: 'repeats', tone: 'violet' },
  { id: 'never_paid', tone: 'orange' },
]

export function AccountsBand({ view, search, todayLabel, money, short, gradeLabel, loading, owedMissing, onFlag, onGrade, actions }: {
  view: AccountsView
  search: AccountsSearch
  todayLabel: string
  money: (n: number) => string
  short: (n: number) => string
  gradeLabel: (g: string) => string
  loading: boolean
  /** Owed is not known (the year's summary is still being read, or its parts do not add up): a dash, and why when there is a reason. */
  owedMissing?: string
  onFlag: (f: AccountFlag) => void
  onGrade: (g: string) => void
  actions: React.ReactNode
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const b = view.band
  const ages = [
    { id: 'notDue', value: b.notDue, tone: 'rest' as const },
    { id: 'd1_30', value: b.d1_30, tone: 'part' as const },
    { id: 'd31_60', value: b.d31_60, tone: 'part' as const },
    { id: 'd60plus', value: b.d60plus, tone: 'red' as const },
    { id: 'other', value: b.other, tone: 'rest' as const },
    { id: 'previous', value: b.previous, tone: 'violet' as const },
  ]
  // Grades and flags read ages and repeats: nothing shows until they are in.
  const flags = loading ? [] : FLAGS.filter((f) => view.flags[f.id] > 0)
  // The grades with the most late money, never every grade: the Grade filter lists them all.
  const ranked = loading ? [] : [...b.byGrade].sort((x, y) => y.late - x.late || y.owed - x.owed)
  const top4 = ranked.slice(0, 4)
  const picked = ranked.find((g) => g.grade === search.grade)
  const shown = picked && !top4.includes(picked) ? [...top4.slice(0, 3), picked] : top4
  const hidden = Math.max(0, ranked.length - shown.length)
  const top = Math.max(1, ...shown.map((g) => g.owed))
  return (
    <PulseBand
      label={k('band')}
      head={
        <>
          <span><b className="font-semibold text-[rgb(var(--text-primary))]">{k('title')}</b> · {k('today', { date: todayLabel })}</span>
          <span className="flex-1" />
          {actions}
        </>
      }
    >
      <PulseSection
        tone="red"
        label={k('owed.label')}
        value={loading || owedMissing !== undefined ? '—' : <Figure name="owed" value={b.owed}>{money(b.owed)}</Figure>}
        unit={k('owed.unit', { count: b.owing, total: b.accounts })}
        caption={loading ? undefined : owedMissing !== undefined ? owedMissing || undefined : (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {ages.filter((a) => a.id !== 'other' || a.value > 0).map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{short(a.value)}</b></span>)}
          </span>
        )}
      >
        {owedMissing === undefined && (
          <>
            <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
            <span className="mt-1 block text-xs text-[rgb(var(--text-tertiary))]">{k('owed.note')}</span>
          </>
        )}
      </PulseSection>
      <PulseSection
        tone="blue"
        label={k('grades.label')}
        caption={loading ? undefined : hidden > 0 ? k('grades.more', { count: hidden }) : k('grades.caption')}
      >
        <ul className="flex flex-col gap-1.5" aria-label={k('grades.label')}>
          {shown.map((g) => {
            const on = search.grade === g.grade
            const label = k('grades.bar', { grade: gradeLabel(g.grade), owed: money(g.owed), late: money(g.late) })
            return (
              <li key={g.grade}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={label}
                  title={label}
                  onClick={() => onGrade(g.grade)}
                  className={cn(
                    'grid w-full grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-0.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                    on ? 'bg-[rgb(var(--tint-soft))]' : 'hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                  )}
                >
                  <span className="truncate font-medium text-[rgb(var(--text-primary))]">{gradeLabel(g.grade)}</span>
                  <span className="flex h-2 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                    <span className="block h-full bg-[rgb(var(--state-danger-fg))]" style={{ width: `${(g.late / top) * 100}%` }} />
                    <span className="block h-full bg-[rgb(var(--tint)/0.45)]" style={{ width: `${((g.owed - g.late) / top) * 100}%` }} />
                  </span>
                  <span className="tabular-nums text-[rgb(var(--text-secondary))]">{short(g.late > 0 ? g.late : g.owed)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </PulseSection>
      <PulseSection tone="orange" label={k('todo.label')} caption={loading ? undefined : flags.length ? k('todo.caption') : k('todo.none')}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={k('todo.label')}>
          {flags.map((f) => <Flag key={f.id} tone={f.tone} count={view.flags[f.id]} label={k(`todo.${f.id}`, { count: view.flags[f.id] })} pressed={search.flag === f.id} onClick={() => onFlag(f.id)} />)}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
