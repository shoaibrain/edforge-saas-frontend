import { Link } from '@tanstack/react-router'
import { Bell, ChevronRight, Clock, PenLine, Sun, Sunrise, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, localDigits } from '@edforge/date-utils'
import { BellRibbon, StatusBadge, cn, focusRing, type BellTone } from '@edforge/ui'
import type { BellScheduleResponseDto, ShiftProfileResponseDto } from '@edforge/types/scheduling'
import { useSettings } from '@/lib/shell-context'
import { bellHours } from '@/lib/scheduling/shifts'
import { orderByCatalog } from '../classes/grades'
import { clock, hoursText } from '../classes/parts'
import { fallbackNeeded, overlapOf, rightNow, span, type DayColumn, type ShiftCard } from './day'

export const DAY_ROUTE = '/academics/setup/day'
export const shiftSearch = (shift: string) => ({ shift })

export function useDayText() {
  const { t, i18n } = useTranslation('scheduling')
  const { calendarSystem } = useSettings()
  const language = i18n.language
  const n = (value: number) => localDigits(String(value), language)
  const k = (key: string, values?: Record<string, unknown>) => t(`day.${key}`, values)
  const time = (value: string | null) => clock(value, language)
  const hours = (start: string | null, end: string | null) => hoursText(start, end, language)
  const date = (iso: string) => formatSchoolDate(iso, 'medium', { calendar: calendarSystem, language })
  return { t, k, n, language, time, hours, date }
}

type Text = ReturnType<typeof useDayText>

/** "Nursery to Grade 2", or the one name. */
export function gradeSpan(codes: readonly string[], nameOf: (code: string) => string, k: Text['k'], form: 'gradeSpan' | 'gradeRange' = 'gradeSpan'): string {
  const ordered = orderByCatalog(codes)
  const list = ordered.length === codes.length ? ordered : [...codes]
  if (list.length === 0) return ''
  if (list.length === 1) return nameOf(list[0]!)
  return k(form, { first: nameOf(list[0]!), last: nameOf(list[list.length - 1]!) })
}

// The fallback bell keeps its own name, with a fallback note, so the timeline and the shift card name it the same way (#1246).
export const columnName = (c: DayColumn, k: Text['k']) =>
  c.fallback ? (c.name?.trim() ? k('fallbackNamed', { name: c.name.trim() }) : k('fallbackLabel')) : c.name?.trim() || k('source.class_periods')

export function columnGrades(c: DayColumn, columns: readonly DayColumn[], nameOf: (code: string) => string, k: Text['k'], form: 'gradeSpan' | 'gradeRange' = 'gradeSpan') {
  if (c.gradeLevels) return gradeSpan(c.gradeLevels, nameOf, k, form)
  return columns.some((o) => o.gradeLevels) ? k('everyOtherGrade') : k('wholeSchool')
}

export const TONE: Record<BellTone, { icon: LucideIcon; chip: string; ink: string }> = {
  morning: { icon: Sunrise, chip: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', ink: 'text-[rgb(var(--crayon-gold-ink))]' },
  day: { icon: Sun, chip: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]', ink: 'text-[rgb(var(--crayon-blue-ink))]' },
  academics: { icon: Clock, chip: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]', ink: 'text-[rgb(var(--area-academics-ink))]' },
}

/** The shifts side by side on one time axis, with the now line and the hand-over band. */
export function Timeline({ columns, now, nameOf, label }: { columns: DayColumn[]; now?: string; nameOf: (code: string) => string; label: string }) {
  const { k, time } = useDayText()
  const whole = span(columns)
  const both = overlapOf(columns)
  if (!whole) return null
  const overlap = both ? { ...both, label: k('overlapLabel', { from: time(both.start), to: time(both.end) }) } : undefined
  return (
    <section aria-label={label} className="flex flex-col">
      <div className="flex gap-3 pb-2 ps-15">
        {columns.map((c) => {
          const Icon = TONE[c.tone].icon
          return (
            <span key={c.id} className={cn('flex min-w-0 flex-1 items-center gap-1.5 text-phone-footnote font-bold', TONE[c.tone].ink)}>
              <Icon className="h-3.75 w-3.75 flex-none" aria-hidden="true" />
              <span className="truncate">{columnName(c, k)}</span>
              <span className="truncate font-medium text-[rgb(var(--text-tertiary))]">{columnGrades(c, columns, nameOf, k, 'gradeRange')}</span>
            </span>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-3">
        {columns.map((c, i) => (
          <BellRibbon
            key={c.id}
            orientation="vertical"
            blocks={c.blocks}
            tone={c.tone}
            dayStart={whole.start}
            dayEnd={whole.end}
            now={now}
            overlap={overlap}
            showRuler={i === 0}
            label={columnName(c, k)}
            className={cn('min-w-0', i === 0 ? 'flex-[1_1_60px]' : 'flex-[1_1_0] [&_[data-testid=bell-now]>span]:hidden')}
          />
        ))}
      </div>
    </section>
  )
}

/** What is on right now: the period each shift is in, when it ends, and who arrives next. */
export function RightNowCard({ columns, now }: { columns: DayColumn[]; now: string }) {
  const { k, n, time } = useDayText()
  const state = rightNow(columns, now)
  if (!state) return null
  const title =
    state.kind === 'before'
      ? k('beforeStart', { time: time(state.start) })
      : state.kind === 'after'
        ? k('afterEnd')
        : state.now.map((x) => (x.block ? k('nowIn', { shift: columnName(x.column, k), period: x.block.name }) : k('between', { shift: columnName(x.column, k) }))).join(' · ')
  const first = state.kind === 'in' ? state.now[0] : undefined
  const sub =
    state.kind === 'before'
      ? state.arrivals.map((c) => k('arrives', { shift: columnName(c, k), time: time(c.start) })).join(' ')
      : state.kind === 'in'
      ? [first ? k('endsIn', { count: first.endsIn, n: n(first.endsIn) }) : '', state.next ? k('arrives', { shift: columnName(state.next, k), time: time(state.next.start) }) : '']
          .filter(Boolean)
          .join(' ')
      : ''
  return (
    <section aria-label={k('rightNow', { time: time(now) })} className="flex flex-col gap-1.5 rounded-[14px] bg-[rgb(var(--background-inverse))] px-4 py-3.5 text-[rgb(var(--text-inverted))]">
      <span className="text-xs font-semibold uppercase tracking-[0.04em] opacity-75">{k('rightNow', { time: time(now) })}</span>
      <span className="text-phone-headline font-bold leading-snug">{title}</span>
      {sub && <span className="text-phone-footnote opacity-85">{sub}</span>}
    </section>
  )
}

/** Who a shift card is for. A school-wide bell that no grade needs today is the fallback, not a second day. */
export function shiftGrades(card: ShiftCard, others: readonly ShiftCard[], enabled: readonly string[], nameOf: (code: string) => string, k: ReturnType<typeof useDayText>['k']): string {
  if (card.graded) return gradeSpan(card.bell.gradeLevels!, nameOf, k)
  const graded = others.filter((o) => o.graded).map((o) => ({ gradeLevels: o.bell.gradeLevels ?? [] }))
  if (graded.length === 0) return k('wholeSchool')
  return fallbackNeeded(graded, enabled) ? k('everyOtherGrade') : k('fallbackCovered')
}

const SHIFT_CARD = 'flex min-h-16 items-center gap-3 rounded-[14px] bg-[rgb(var(--background-secondary))] px-3.5 py-3 shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]'

export function ShiftCardLink({ card, nameOf, others, enabled = [], canEdit = true }: { card: ShiftCard; nameOf: (code: string) => string; others: readonly ShiftCard[]; enabled?: readonly string[]; canEdit?: boolean }) {
  const { k, hours, date } = useDayText()
  const { icon: Icon, chip } = TONE[card.tone]
  const name = card.bell.bellScheduleName
  const grades = shiftGrades(card, others, enabled, nameOf, k)
  const line = [hours(card.start, card.end), grades].filter(Boolean).join(' · ')
  const body = (
    <>
      <span aria-hidden="true" className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl', chip)}>
        <Icon className="h-5.5 w-5.5" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
          <span className="truncate">{name}</span>
          {card.isDefault && <StatusBadge tone="neutral">{k('default')}</StatusBadge>}
        </span>
        {line && <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{line}</span>}
        {card.startsOn && <span className="text-xs text-[rgb(var(--state-warning-fg))]">{k('startsOn', { date: date(card.startsOn) })}</span>}
      </span>
    </>
  )
  // Someone who may not change shifts reads the card; it isn't a link to a form they can't open.
  if (!canEdit) return <div className={SHIFT_CARD}>{body}</div>
  return (
    <Link
      to={DAY_ROUTE}
      search={shiftSearch(card.bell.bellScheduleId) as never}
      aria-label={k('editShift', { name })}
      className={cn(SHIFT_CARD, focusRing)}
    >
      {body}
      <ChevronRight className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </Link>
  )
}

export const SPECIAL_TONE = {
  testing: { icon: PenLine, chip: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]' },
  other: { icon: Clock, chip: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
} as const

/** "9:00 – 13:00 · 4 periods" for a special day's bell. */
export function specialLine(bell: BellScheduleResponseDto, text: Text): string {
  const { start, end } = bellHours(bell)
  const periods = bell.instructionalPeriodCount ?? bell.periodCount
  return [text.hours(start, end), periods ? text.k('periods', { count: periods, n: text.n(periods) }) : ''].filter(Boolean).join(' · ')
}

export const dayTypeName = (bell: BellScheduleResponseDto, k: Text['k']) => bell.bellScheduleName || k(`dayTypes.${bell.dayType ?? 'special'}`)

/** The bell set on today's date itself, by name, or null when today follows its usual bell. */
export function pinnedBell(profile: ShiftProfileResponseDto | null): string | null {
  const bell = profile?.bell?.source === 'calendar_date' ? profile.bell : profile?.gradeBells?.find((g) => g.bell.source === 'calendar_date')?.bell
  return bell ? bell.name || '' : null
}

/** Today's own bell: the calendar's bell marker and "Set for this date", said as "Exam day bell set for this date". */
export function PinnedBell({ name }: { name: string }) {
  const { t, k } = useDayText()
  const label = name ? t('calendar:marks.bell', { name }) : t('calendar:marks.bellUnnamed')
  return (
    <span role="img" aria-label={label} className="inline-flex min-h-6 items-center gap-1.5 rounded-full bg-[rgb(var(--tint-soft))] py-0.5 pe-2.5 ps-1 text-xs font-semibold text-[rgb(var(--tint-ink))]">
      <span aria-hidden="true" className="grid h-4.5 w-4.5 place-items-center rounded-full bg-[rgb(var(--background-secondary))]">
        <Bell className="h-3 w-3" strokeWidth={2.4} />
      </span>
      <span aria-hidden="true">{k('source.calendar_date')}</span>
    </span>
  )
}
