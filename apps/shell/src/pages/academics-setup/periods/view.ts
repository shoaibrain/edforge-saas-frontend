/** Props and words both layouts of Periods and bells share. */
import { useCallback } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useAccountBack } from '@edforge/ui'
import { isRefusal, readApiError, singleHolderMessageKey } from '@edforge/api-client'
import { localDigits, periodClock, weekdayName } from '@edforge/date-utils'
import { clockOf, type PeriodSet, type PossibleOverlap, type SetRow } from './sets'

export interface PeriodsProps {
  sets: PeriodSet[]
  hours: { start: number; end: number } | null
  overlaps: PossibleOverlap[]
  selected: PeriodSet | undefined
  select: (key: string) => void
  /** Class periods or bell schedules failed to load; the rest still shows. */
  partial: boolean
  /** Opens the bell set panel: a bell schedule's set key, or null for a new bell set. */
  openBellSet: (key: string | null) => void
  /** Opens the period panel on a set: one of its rows, or null to add a period to it. */
  openPeriod: (setKey: string, rowId: string | null) => void
}

/**
 * A failed write in words: the single-holder races, a refusal, a set or
 * period still in use, a conflict
 * (409, in the words of what was being saved), what the server didn't accept
 * (400/422, with its reason), or a plain retry.
 */
export function useWriteError(): (err: unknown, conflict: string) => string {
  const { t } = useTranslation('calendar')
  const common = useTranslation('common').t
  return useCallback(
    (err: unknown, conflict: string) => {
      const holder = singleHolderMessageKey(err)
      if (holder) return String(common(holder))
      if (isRefusal(err)) return t('periods.write.refused')
      const { status, message, code } = readApiError(err)
      // #1628: a bell set or period that classes still meet in cannot be deleted (409, by code).
      if (code === 'BELL_SCHEDULE_IN_USE') return t('periods.write.bellInUse')
      if (code === 'CLASS_PERIOD_IN_USE') return t('periods.write.periodInUse')
      if (status === 409) return conflict
      if (status === 400 || status === 422) return t('periods.write.invalid', { message })
      return t('periods.write.failed')
    },
    [t, common],
  )
}

/** "‹ Academics", or "‹ Account" when the phone account sheet opened the page. */
export function usePeriodsBack() {
  const { t } = useTranslation('calendar')
  return useAccountBack({ label: t('periods.back'), href: '/academics' })
}

/** A saved name that only says the class's place: "Period 3", "P3" or the localized "Period 3", for the third class. */
export function isSlotName(saved: string, number: number, localized: readonly string[] = []): boolean {
  if (localized.includes(saved)) return true
  const m = /^(?:period|p)\s*0*(\d+)$/i.exec(saved)
  return !!m && Number(m[1]) === number
}

export function usePeriodText() {
  const { t, i18n } = useTranslation('calendar')
  const language = i18n.language
  const n = (v: number | string) => localDigits(String(v), language)
  const clock = (minutes: number) => n(periodClock(clockOf(minutes)))
  const setName = (set: Pick<PeriodSet, 'label'>) => set.label ?? t('periods.noSet')
  /** A class's place in its set: "Upper P3", or "Period 3" with no set. */
  const slotName = (set: Pick<PeriodSet, 'label' | 'source'>, row: SetRow) =>
    set.label && set.source === 'periods' ? t('periods.name', { set: set.label, n: n(row.number) }) : t('periods.nameNoSet', { n: n(row.number) })
  const rowName = (set: Pick<PeriodSet, 'label' | 'source'>, row: SetRow) => {
    if (row.kind === 'class') {
      // The name the school saved ("Club hour") shows as saved (#976 QA P2). Only a bare
      // "Period 3" for the third class, or no name, reads as its place in the set.
      const saved = row.name?.trim() ?? ''
      return !saved || isSlotName(saved, row.number, [t('periods.nameNoSet', { n: row.number }), t('periods.nameNoSet', { n: n(row.number) })]) ? slotName(set, row) : saved
    }
    if (row.periodType === 'recess' || row.periodType === 'lunch') {
      // A break the school named ("Tiffin") shows as saved; only the stock
      // "Recess"/"Lunch" name reads as the type, in the person's language.
      const label = t(row.periodType === 'recess' ? 'periods.recess' : 'periods.lunch')
      const saved = row.name?.trim() ?? ''
      return !saved || saved.toLowerCase() === row.periodType || saved === label ? label : saved
    }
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
      a: slotName({ label: o.a.set, source: 'periods' }, o.a.row),
      aRange: range(o.a.row.start, o.a.row.end),
      b: slotName({ label: o.b.set, source: 'periods' }, o.b.row),
      bRange: range(o.b.row.start, o.b.row.end),
    })
  return { t, language, n, clock, setName, rowName, range, minutes, days, summary, overlap }
}
