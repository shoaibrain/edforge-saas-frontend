/** A calendar with no dates yet. Whoever may add them gets the year's public holidays, ready to check. */
import { addIsoDays, bsOf } from '@edforge/date-utils'
import { CalendarEmpty, CalendarPane } from '@edforge/ui'
import { useSchoolDates } from '../../../components/calendar'
import { useShell, useTenant } from '../../../lib/shell-context'
import type { SchoolRecord } from '../../../services/tenant.service'
import { seedHolidays, useHolidaySeedList } from '../../academics-setup/year/holidays'
import { weekdayOf } from './dates'
import { StepLink } from './StepLink'
import type { Scene } from './scene'
import { leads } from './views'
import { WORDS } from './words'

const SHOWN = 4

/** The days a break takes from school: its weekends were off anyway. */
function schoolDaysIn(from: string, to: string | undefined, weekend: readonly number[]): number {
  let days = 0
  for (let date = from; date <= (to || from); date = addIsoDays(date, 1)) if (!weekend.includes(weekdayOf(date))) days += 1
  return days || 1
}

export function EmptyPane({ scene: { role, today, dates, weekend } }: { scene: Pick<Scene, 'role' | 'today' | 'dates' | 'weekend'> }) {
  const { activeSchool } = useShell()
  const { archetype } = useTenant()
  const { data } = useHolidaySeedList(archetype ?? 'GENERIC', bsOf(today)?.year ?? null, leads(role))
  const holidays = data?.seed ? seedHolidays(data.seed) : []
  const school = useSchoolDates()
  const year = school.dates ? dates.schoolYear(school.dates.start, school.dates.end) : dates.year(today)
  return (
    <CalendarPane>
      <CalendarEmpty
        // The frame calls a school by its short name where it has one.
        school={(activeSchool as SchoolRecord | null)?.shortName || activeSchool?.name || ''}
        {...(leads(role) &&
          holidays.length > 0 && {
            start: {
              year,
              source: WORDS.publicList,
              ...(holidays.length > SHOWN && school.dates && { rest: WORDS.restOfYear(dates.month(school.dates.start), dates.month(school.dates.end)) }),
            holidays: holidays.slice(0, SHOWN).map(({ name, date, endDate }) => ({ id: `${date}-${name}`, name, when: endDate && endDate !== date ? WORDS.run(dates.shortDay(date), dates.shortDay(endDate)) : dates.shortDay(date), days: schoolDaysIn(date, endDate, weekend) })),
              actions: <StepLink href="/academics/setup/year">{WORDS.holidays(year)}</StepLink>,
            },
          })}
      />
    </CalendarPane>
  )
}
