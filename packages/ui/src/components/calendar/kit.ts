/**
 * Calendar app kit (#717 CK-03a): the event and layer roles, their colours
 * (calendar spec §4.2) and the words, from the `calendar` namespace.
 */
import { useTranslation } from 'react-i18next'
import { adMonthShort, bsMonthName, bsRange, localDigits, weekdayName } from '@edforge/date-utils'

export type CalendarRole = 'event' | 'closure' | 'exam' | 'staff' | 'fee' | 'leave' | 'timetable'

export type CalendarView = 'day' | 'week' | 'month' | 'year' | 'schedule'

export interface CalendarEvent {
  id: string
  title: string
  role: CalendarRole
  /** First AD day, YYYY-MM-DD. */
  start: string
  /** Last AD day, inclusive. */
  end?: string
  /** Start time, HH:mm; an event without one is all-day. */
  time?: string
  /** A seeded date that may still move (§10.3, SEED-01): drawn outlined and hatched, with the word. */
  provisional?: boolean
}

/** The provisional mark: an outline and a light hatch, never colour alone (§10.3). */
export const PROVISIONAL_CLASSES =
  'outline outline-1 -outline-offset-1 outline-[rgb(var(--text-secondary))] bg-[repeating-linear-gradient(135deg,rgb(var(--cal-separator))_0_2px,transparent_2px_7px)]'

/** Fill, ink and mark classes per role: exams academics, staff days and leave people, fees finance, events neutral. */
export const ROLE_CLASSES: Record<CalendarRole, { band: string; mark: string; ink: string }> = {
  exam: {
    band: 'bg-[rgb(var(--cal-exam-soft))] text-[rgb(var(--cal-exam-ink))]',
    mark: 'bg-[rgb(var(--cal-exam))]',
    ink: 'text-[rgb(var(--cal-exam-ink))]',
  },
  staff: {
    band: 'bg-[rgb(var(--cal-staff-soft))] text-[rgb(var(--cal-staff-ink))]',
    mark: 'bg-[rgb(var(--cal-staff))]',
    ink: 'text-[rgb(var(--cal-staff-ink))]',
  },
  leave: {
    band: 'bg-[rgb(var(--cal-staff-soft))] text-[rgb(var(--cal-staff-ink))]',
    mark: 'border-2 border-[rgb(var(--cal-staff))]',
    ink: 'text-[rgb(var(--cal-staff-ink))]',
  },
  fee: {
    band: 'bg-[rgb(var(--cal-fee-soft))] text-[rgb(var(--cal-fee-ink))]',
    mark: 'bg-[rgb(var(--cal-fee))]',
    ink: 'text-[rgb(var(--cal-fee-ink))]',
  },
  event: {
    band: 'bg-[rgb(var(--cal-track))] text-[rgb(var(--text-primary))]',
    mark: 'bg-[rgb(var(--cal-event))]',
    ink: 'text-[rgb(var(--text-primary))]',
  },
  closure: {
    band: 'bg-[rgb(var(--cal-closed-fill))] text-[rgb(var(--cal-closed-text))]',
    mark: 'border border-[rgb(var(--cal-separator))] bg-[rgb(var(--cal-closed-fill))]',
    ink: 'text-[rgb(var(--cal-closed-text))]',
  },
  timetable: {
    band: 'bg-[rgb(var(--cal-track))] text-[rgb(var(--text-primary))]',
    mark: 'bg-[rgb(var(--cal-term-band))]',
    ink: 'text-[rgb(var(--text-primary))]',
  },
}

const isNe = (lang?: string | null) => /^ne(\b|[-_])/i.test(lang ?? '')

export function useCalendarKitText() {
  const { t, i18n } = useTranslation('calendar')
  const lang = i18n.language
  const n = (value: string | number) => localDigits(value, lang)
  const tc = (key: string, defaultValue: string, values: Record<string, unknown> = {}) => t(key, { defaultValue, ...values })
  const adDay = (iso: string, withYear = false) => {
    const text = `${adMonthShort(Number(iso.slice(5, 7)), lang)} ${n(Number(iso.slice(8, 10)))}`
    return withYear ? `${text}, ${n(iso.slice(0, 4))}` : text
  }
  return {
    t: tc,
    lang,
    ne: isNe(lang),
    n,
    month: (month: number) => bsMonthName(month, lang),
    weekday: (weekday: number, form: 'long' | 'short' | 'narrow' = 'short') => weekdayName(weekday, lang, form),
    adDay,
    monthYear: (year: number, month: number) => tc('monthYear', '{{month}} {{year}}', { month: bsMonthName(month, lang), year: n(year) }),
    /** "Nov 16 – Dec 15, 2026", or with both years when the month crosses the AD new year. */
    adRange: (year: number, month: number) => {
      const range = bsRange(year, month)
      if (!range) return ''
      const sameYear = range.start.slice(0, 4) === range.end.slice(0, 4)
      return tc('adRange', '{{from}} – {{to}}', { from: adDay(range.start, !sameYear), to: adDay(range.end, true) })
    },
    /** "29 days"; months run 29 to 32 days. */
    monthLength: (count: number) => tc('monthLength', '{{n}} days', { count, n: n(count) }),
    provisional: () => tc('provisional', 'Provisional'),
    schoolDays: (count: number) => tc('schoolDays', '{{n}} school days', { count, n: n(count) }),
    view: (view: CalendarView) =>
      tc(`views.${view}`, { day: 'Day', week: 'Week', month: 'Month', year: 'Year', schedule: 'Schedule' }[view]),
    role: (role: CalendarRole) =>
      tc(`roles.${role}`, {
        event: 'School event',
        closure: 'Closed',
        exam: 'Exam',
        staff: 'Staff day',
        fee: 'Fee due',
        leave: 'Staff leave',
        timetable: 'Class',
      }[role]),
  }
}

export type CalendarKitText = ReturnType<typeof useCalendarKitText>
