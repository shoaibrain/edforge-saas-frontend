/**
 * The drawn School day settings page (shell-settings-school-day): the bell in
 * sentences and the shifts. A sentence about periods opens the bell it came
 * from; everything else opens the planner (`?manage`) until the settings
 * editors are drawn. The drawn attendance and care rules and the scope lines
 * are left out: the server holds no value for them.
 */
import { Fragment, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Clock, Sunrise, Utensils } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { toMinutes } from '@edforge/ui'
import { localDigits, weekdayName } from '@edforge/date-utils'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useDockPlace } from '@edforge/config/dock-place'
import {
  ErrorState,
  PageHead,
  ReadOnlyLine,
  SettingValue,
  SettingsFoot,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
} from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { tenantService } from '@/services/tenant.service'
import { clock } from '../classes/parts'
import { span, usualPeriodMinutes } from './day'
import type { DayData } from './useDayData'
import { DAY_ROUTE, useDayText } from './parts'
import { NEW_SHIFT } from './search'

const to = (search: Record<string, unknown>) => ({ to: DAY_ROUTE, search: search as never })
const PLANNER = to({ manage: true })

/** A translated sentence with controls where its `[[…]]` marks are, in whatever order the language puts them. */
function sentence(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\[\[(\w+)\]\]/).map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>)
}

export function DrawnDayPage({ schoolId, data, canEdit, canCreate }: { schoolId: string; data: DayData; canEdit: boolean; canCreate: boolean }) {
  const { k } = useDayText()
  const { t, i18n } = useTranslation('nav')
  const language = i18n.language
  const navigate = useNavigate()
  const { activeSchool } = useActiveSchool()
  const phone = useBreakpoint() === 'phone'
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: t('settings'), href: '/settings' } })
  const config = useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })

  const n = (value: number) => localDigits(String(value), language)
  const at = (value: string) => clock(value, language)
  const list = new Intl.ListFormat(language, { type: 'conjunction' })

  const days = [...((config.data as { schoolDays?: number[] } | undefined)?.schoolDays ?? [])].sort((a, b) => a - b)
  const inARow = days.length > 2 && days.every((d, i) => i === 0 || d === days[i - 1]! + 1)
  const dayNames = days.map((d) => weekdayName(d, language, 'long'))
  const daysText = inARow ? k('drawn.range', { from: dayNames[0], to: dayNames[dayNames.length - 1] }) : list.format(dayNames)

  const cards = data.cards
  const main = cards.find((c) => c.isDefault) ?? cards[0]
  const hours =
    span(cards.flatMap((c) => (c.start && c.end ? [{ start: c.start, end: c.end }] : []))) ??
    (config.data?.startTime && config.data.endTime ? { start: config.data.startTime, end: config.data.endTime } : null)
  const periods = [...(main?.bell.classPeriods ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime))
  const lessons = periods.filter((p) => p.isAcademic !== false && (!p.periodType || p.periodType === 'instructional'))
  const minutes = main ? usualPeriodMinutes([main.bell], data.today) : null
  const lunch = periods.find((p) => p.periodType === 'lunch')
  const beforeLunch = lunch ? [...lessons].reverse().find((p) => toMinutes(p.endTime) <= toMinutes(lunch.startTime)) : undefined

  const openBell = () => void navigate(main && canEdit ? to({ shift: main.bell.bellScheduleId }) : PLANNER)
  // The school week and school hours are school configuration, which the server lets only an admin save.
  const isAdmin = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const value = (text: string, onPress: () => void, may = canEdit) => (
    <SettingValue readOnly={!may} onPress={onPress}>
      {text}
    </SettingValue>
  )
  const planner = () => void navigate(PLANNER)

  const loading = data.isLoading || config.isLoading
  const failed = data.isError || config.isError
  const retry = () => {
    data.retry()
    if (config.isError) void config.refetch()
  }

  return (
    <SettingsPage busy={loading} head={<PageHead title={k('title')} sub={activeSchool?.name} className={phone ? '[&>div]:mt-0' : undefined} />}>
      {loading ? (
        <SettingsSkeleton />
      ) : failed ? (
        <ErrorState title={k('drawn.loadFailed')} onRetry={retry} />
      ) : (
        <>
          <SettingsSection title={k('drawn.bell')}>
            <SettingsRules>
              {hours && (
                <SettingsRule icon={Sunrise}>
                  {sentence(k(days.length ? 'drawn.runs' : 'drawn.runsHours', { days: '[[days]]', from: '[[from]]', to: '[[to]]' }), {
                    days: value(daysText, () => void navigate({ to: '/academics/setup/year', search: { manage: true } } as never), isAdmin),
                    from: value(at(hours.start), planner, isAdmin),
                    to: value(at(hours.end), planner, isAdmin),
                  })}
                </SettingsRule>
              )}
              {lessons.length > 0 && minutes !== null && (
                <SettingsRule icon={Clock}>
                  {sentence(k('drawn.has', { periods: '[[periods]]', minutes: '[[minutes]]' }), {
                    periods: value(k('drawn.periods', { count: lessons.length, n: n(lessons.length) }), openBell),
                    minutes: value(k('drawn.minutes', { count: minutes, n: n(minutes) }), openBell),
                  })}
                </SettingsRule>
              )}
              {lunch && (
                <SettingsRule icon={Utensils}>
                  {sentence(k(beforeLunch ? 'drawn.lunchAfter' : 'drawn.lunch', { time: '[[time]]', period: beforeLunch?.classPeriodName }), {
                    time: value(k('drawn.range', { from: at(lunch.startTime), to: at(lunch.endTime) }), openBell),
                  })}
                </SettingsRule>
              )}
            </SettingsRules>
          </SettingsSection>
          {cards.length === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
              <b>{k('drawn.emptyTitle')}</b>
              {canCreate && (
                <Link {...to({ shift: NEW_SHIFT })} className="ef-btn filled touch">
                  {k('drawn.add')}
                </Link>
              )}
            </div>
          ) : (
            <SettingsSection title={k('drawn.shifts')}>
              <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
                {cards.map((card) => (
                  <li key={card.bell.bellScheduleId} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                    <Link
                      {...(canEdit ? to({ shift: card.bell.bellScheduleId }) : PLANNER)}
                      className={`flex min-h-14 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline ${focusRingInset}`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="text-base leading-5.5 font-medium">{card.bell.bellScheduleName}</b>
                        {card.graded && (
                          <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                            {list.format((card.bell.gradeLevels ?? []).map(data.nameOf))}
                          </small>
                        )}
                      </span>
                      {card.start && card.end && (
                        <span className="tabular-nums text-[rgb(var(--text-secondary))]">{k('drawn.range', { from: at(card.start), to: at(card.end) })}</span>
                      )}
                      <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
                    </Link>
                  </li>
                ))}
              </ul>
              <SettingsFoot className="flex flex-wrap gap-x-4">
                {canCreate && (
                  <Link {...to({ shift: NEW_SHIFT })} className="ef-tlink mx-0! px-0!">
                    {k('drawn.addBell')}
                  </Link>
                )}
                <Link {...PLANNER} className="ef-tlink mx-0! px-0!">
                  {k(canEdit || canCreate ? 'drawn.planner' : 'drawn.seePlanner')}
                </Link>
              </SettingsFoot>
            </SettingsSection>
          )}
          {cards.length === 0 && (
            <Link {...PLANNER} className="ef-tlink self-start">
              {k(canEdit || canCreate ? 'drawn.planner' : 'drawn.seePlanner')}
            </Link>
          )}
          {!canEdit && <ReadOnlyLine>{k('drawn.readOnly')}</ReadOnlyLine>}
        </>
      )}
    </SettingsPage>
  )
}
