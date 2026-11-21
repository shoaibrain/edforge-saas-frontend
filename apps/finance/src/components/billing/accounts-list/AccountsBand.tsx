/**
 * The Student accounts band: what is owed now by how late, previous dues
 * apart; owed by grade (a grade filters the list); and the to-do flags.
 */
import { useTranslation } from '@edforge/i18n'
import { Flag, PulseBand, PulseSection, StackBar, cn } from '@edforge/ui'
import type { AccountsSearch } from '../../../lib/finance'
import type { AccountFlag, AccountsView } from './accounts-view'

const FLAGS: { id: AccountFlag; tone: 'red' | 'violet' | 'orange' }[] = [
  { id: 'over60', tone: 'red' },
  { id: 'repeats', tone: 'violet' },
  { id: 'never_paid', tone: 'orange' },
]

export function AccountsBand({ view, search, todayLabel, money, short, gradeLabel, loading, onFlag, onGrade, actions }: {
  view: AccountsView
  search: AccountsSearch
  todayLabel: string
  money: (n: number) => string
  short: (n: number) => string
  gradeLabel: (g: string) => string
  loading: boolean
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
  const top = Math.max(1, ...(loading ? [] : b.byGrade).map((g) => g.owed))
  // Grades and flags read ages and repeats: nothing shows until they are in.
  const flags = loading ? [] : FLAGS.filter((f) => view.flags[f.id] > 0)
  const byGrade = loading ? [] : b.byGrade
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
        value={loading ? '—' : money(b.owed)}
        unit={k('owed.unit', { count: b.owing, total: b.accounts })}
        caption={loading ? undefined : (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {ages.filter((a) => a.id !== 'other' || a.value > 0).map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{short(a.value)}</b></span>)}
          </span>
        )}
      >
        <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
        <span className="mt-1 block text-xs text-[rgb(var(--text-tertiary))]">{k('owed.note')}</span>
      </PulseSection>
      <PulseSection tone="blue" label={k('grades.label')} caption={k('grades.caption')}>
        <span className="flex h-16 items-end gap-1" role="group" aria-label={k('grades.label')}>
          {byGrade.map((g) => {
            const on = search.grade === g.grade
            return (
              <button
                key={g.grade}
                type="button"
                aria-pressed={on}
                title={k('grades.bar', { grade: gradeLabel(g.grade), owed: money(g.owed), late: money(g.late) })}
                aria-label={k('grades.bar', { grade: gradeLabel(g.grade), owed: money(g.owed), late: money(g.late) })}
                onClick={() => onGrade(g.grade)}
                className={cn('flex h-full min-w-6 flex-1 flex-col justify-end gap-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', on && 'bg-[rgb(var(--crayon-blue-soft))]')}
              >
                <span className="block w-full rounded-t bg-[rgb(var(--crayon-blue))]" style={{ height: `${Math.max(4, ((g.owed - g.late) / top) * 100)}%` }} />
                <span className="block w-full bg-[rgb(var(--state-danger-fg))]" style={{ height: `${(g.late / top) * 100}%` }} />
                <span className="truncate text-2xs text-[rgb(var(--text-tertiary))]">{gradeLabel(g.grade)}</span>
              </button>
            )
          })}
        </span>
      </PulseSection>
      <PulseSection tone="orange" label={k('todo.label')} caption={loading ? undefined : flags.length ? k('todo.caption') : k('todo.none')}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={k('todo.label')}>
          {flags.map((f) => <Flag key={f.id} tone={f.tone} count={view.flags[f.id]} label={k(`todo.${f.id}`)} pressed={search.flag === f.id} onClick={() => onFlag(f.id)} />)}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
