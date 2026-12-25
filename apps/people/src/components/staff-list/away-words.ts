import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { coversBySubstitute, leaveTypeKey, type AwayKind, type Back, type StaffCover, type UncoveredClass } from '../../lib/people'

/** What kind of absence it is ("Sick leave", "Training", "Morning off"), never the reason given (D-19). */
export function useAwayWords() {
  const { t, i18n } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  const { format } = useSchoolDate()
  const lang = i18n.language
  const kind = (a: AwayKind): string => {
    switch (a.kind) {
      case 'leave':
        return a.type === 'professional_development' ? t('staffDir.kind.training') : t('staffDir.kind.leave', { type: t(leaveTypeKey(a.type, archetype)) })
      case 'morning':
        return t('staffDir.kind.morning')
      case 'afternoon':
        return t('staffDir.kind.afternoon')
      case 'absent':
        return t('staffDir.kind.absent')
      case 'away':
        return t('staffDir.kind.away')
    }
  }
  const weekday = (day: string) => new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
  /** "Tomorrow, Feb 11" in a column; `inLine` for after "back" ("back tomorrow, Feb 11"). */
  const back = (b: Back, inLine = false): string => {
    switch (b.kind) {
      case 'today':
        return t(inLine ? 'staffDir.back.todayInLine' : 'staffDir.back.today')
      case 'tomorrow':
        return t(inLine ? 'staffDir.back.tomorrowInLine' : 'staffDir.back.tomorrow', { date: format(b.day, 'monthDay') })
      case 'on':
        return t('staffDir.back.on', { weekday: weekday(b.day), date: format(b.day, 'monthDay') })
    }
  }
  /** "Sick leave · back tomorrow, Feb 11". */
  const line = (a: AwayKind, b?: Back) => (b ? t('staffDir.kind.backLine', { kind: kind(a), back: back(b, true) }) : kind(a))
  return { kind, back, line }
}

/**
 * Where the classes of someone who isn't in went, in the design's words: "5 A goes to Kyle Lindgren",
 * "10 A goes to Paige Young, 11 B Science to Walter Lawson"; and what still has no cover.
 */
export function useCoverWords() {
  const { t, i18n } = useTranslation('people')
  const d = (s: string) => localDigits(s, i18n.language)
  const list = (items: string[]) => (items.length < 2 ? items[0] ?? '' : t('staffDir.cover.and', { a: items.slice(0, -1).join(', '), b: items[items.length - 1] }))
  /** Who has each class; undefined when nobody does. */
  const goesTo = (c: StaffCover): string | undefined => {
    // "No classes" only for someone with no classroom at all; a free day is just today. With the
    // classrooms unread we don't know which, so nothing is said, as for a failed read.
    if (!c.teaches) return c.hasClassrooms === undefined ? undefined : t(c.hasClassrooms ? 'staffDir.cover.noClassesToday' : 'staffDir.cover.noClasses')
    if (!c.covered.length) return undefined
    return coversBySubstitute(c.covered)
      .map((g, i) => {
        const labels = [...new Set(g.classes.map((x) => (i === 0 || !x.subject ? x.label : t('staffDir.cover.withSubject', { label: x.label, subject: x.subject }))))]
        const classes = d(list(labels))
        return i === 0 ? t(labels.length === 1 ? 'staffDir.cover.goes' : 'staffDir.cover.go', { classes, name: g.by }) : t('staffDir.cover.to', { classes, name: g.by })
      })
      .join(', ')
  }
  const what = (u: UncoveredClass, inPeriod = false) =>
    [u.subject, d(u.label), u.period && (inPeriod ? t('staffDir.cover.inPeriod', { period: d(u.period) }) : d(u.period))].filter(Boolean).join(', ')
  /** "Art, 6 A, Period 2 in Room 107 has no cover". */
  const needs = (u: UncoveredClass) => (u.room ? t('staffDir.cover.needsRoom', { what: what(u), room: d(u.room) }) : t('staffDir.cover.needs', { what: what(u) }))
  /** The card's line under its lead: nothing when every class has someone. */
  const summary = (all: readonly UncoveredClass[]): string | undefined =>
    all.length === 0 ? undefined : all.length === 1 ? t('staffDir.cover.allBut', { what: what(all[0], true) }) : t('staffDir.cover.still', { count: all.length, n: d(String(all.length)) })
  return { goesTo, needs, summary }
}
