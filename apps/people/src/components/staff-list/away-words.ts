import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { leaveTypeKey, type AwayKind, type Back } from '../../lib/people'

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
