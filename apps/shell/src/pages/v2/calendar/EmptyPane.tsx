/** A calendar with no dates yet. Whoever may add them gets the year's public holidays, ready to check. */
import { bsOf } from '@edforge/date-utils'
import { CalendarEmpty, CalendarPane } from '@edforge/ui'
import { useShell, useTenant } from '../../../lib/shell-context'
import { seedHolidays, spanDays, useHolidaySeedList } from '../../academics-setup/year/holidays'
import { StepLink } from './looks'
import type { Scene } from './scene'
import { leads } from './views'
import { WORDS } from './words'

export function EmptyPane({ scene: { role, today, dates } }: { scene: Pick<Scene, 'role' | 'today' | 'dates'> }) {
  const { activeSchool } = useShell()
  const { archetype } = useTenant()
  const { data } = useHolidaySeedList(archetype ?? 'GENERIC', bsOf(today)?.year ?? null, leads(role))
  const holidays = data?.seed ? seedHolidays(data.seed) : []
  const year = dates.year(today)
  return (
    <CalendarPane>
      <CalendarEmpty
        school={activeSchool?.name ?? ''}
        {...(leads(role) &&
          holidays.length > 0 && {
            start: {
              year,
              source: WORDS.publicList,
              holidays: holidays.slice(0, 4).map(({ name, date, endDate }) => ({ id: `${date}-${name}`, name, when: endDate && endDate !== date ? WORDS.run(dates.shortDay(date), dates.shortDay(endDate)) : dates.shortDay(date), days: spanDays(date, endDate) })),
              actions: <StepLink href="/academics/setup/year">{WORDS.holidays(year)}</StepLink>,
            },
          })}
      />
    </CalendarPane>
  )
}
