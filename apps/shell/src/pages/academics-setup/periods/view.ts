/** Props and words both layouts of Periods and bells share. */
import { useTranslation } from '@edforge/i18n'
import { useAccountBack } from '@edforge/ui'
import { localDigits, periodClock, weekdayName } from '@edforge/date-utils'
import { clockOf, type PeriodSet, type PossibleOverlap, type SetRow } from './sets'

export interface PeriodsProps {
  sets: PeriodSet[]
  hours: { start: number; end: number } | null
  overlaps: PossibleOverlap[]
  selected: PeriodSet | undefined
  select: (key: string) => void
  /** Opens the old planner on its school day step, or null when the person can't. */
  openOldPlanner: (() => void) | null
  /** Class periods or bell schedules failed to load; the rest still shows. */
  partial: boolean
}

/** "‹ Academics", or "‹ Account" when the phone account sheet opened the page. */
export function usePeriodsBack() {
  const { t } = useTranslation('calendar')
  return useAccountBack({ label: t('periods.back'), href: '/academics' })
}

export function usePeriodText() {
  const { t, i18n } = useTranslation('calendar')
  const language = i18n.language
  const n = (v: number | string) => localDigits(String(v), language)
  const clock = (minutes: number) => n(periodClock(clockOf(minutes)))
  const setName = (set: Pick<PeriodSet, 'label'>) => set.label ?? t('periods.noSet')
  const rowName = (set: Pick<PeriodSet, 'label' | 'source'>, row: SetRow) => {
    if (row.kind === 'class') {
      return set.label && set.source === 'periods' ? t('periods.name', { set: set.label, n: n(row.number) }) : t('periods.nameNoSet', { n: n(row.number) })
    }
    if (row.periodType === 'recess') return t('periods.recess')
    if (row.periodType === 'lunch') return t('periods.lunch')
    return row.name
  }
  const range = (start: number, end: number) => t('periods.range', { from: clock(start), to: clock(end) })
  const minutes = (count: number) => t('periods.minutes', { count, n: n(count) })
  const days = (list: readonly number[]) => {
    const short = (d: number) => weekdayName(d, language, 'short')
    const run = list.length > 2 && list.every((d, i) => i === 0 || d === list[i - 1] + 1)
    return run ? t('periods.range', { from: short(list[0]), to: short(list[list.length - 1]) }) : list.map(short).join(', ')
  }
  const summary = (set: PeriodSet) =>
    [
      set.days ? days(set.days) : '',
      t('periods.classes', { count: set.classes, n: n(set.classes) }),
      range(set.start, set.end),
      set.isDefault ? t('periods.default') : '',
    ]
      .filter(Boolean)
      .join(' · ')
  const overlap = (o: PossibleOverlap) =>
    t('periods.overlaps.line', {
      a: rowName({ label: o.a.set, source: 'periods' }, o.a.row),
      aRange: range(o.a.row.start, o.a.row.end),
      b: rowName({ label: o.b.set, source: 'periods' }, o.b.row),
      bRange: range(o.b.row.start, o.b.row.end),
    })
  return { t, language, n, clock, setName, rowName, range, minutes, days, summary, overlap }
}
