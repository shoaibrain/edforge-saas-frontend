/**
 * Whole-school timetable (`/academics/setup/timetable`, SET-B11): a leader's
 * view of every class today by period, with the server's teacher load beside
 * it. The entry is on the setup hub and only for `isLeader`; a direct URL by
 * anyone else gets the scope message and no read. The infinite query resets
 * from page 1 after any setup write (the scheduling invalidation map), so a
 * cursor from before the write is never reused.
 */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, DateInput, ErrorState, GroupedList, InlineAlert, ListRow, StatusBadge } from '@edforge/ui'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { schedulingErrorKey, schedulingErrorMessage } from '@/lib/scheduling/errors'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useSchoolTimetable } from '@/hooks/useSchoolTimetable'
import { useShiftProfile } from '@/hooks/useShiftProfile'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import { ownGradeName } from '../classes/grades'
import { clock as clock12 } from '../classes/parts'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import { shiftRows, teacherLoadRows, teacherNames, timetableBlocks } from './timetable'
import type { MobilePageBack } from '@edforge/ui'

const SETUP_HREF = '/academics/setup'

function useTimetableBack(): MobilePageBack {
  const { t } = useTranslation('nav')
  return useSetupBack(t('module.academics'), SETUP_HREF)
}

export default function SchoolTimetablePage() {
  const { t } = useTranslation('scheduling')
  const back = useTimetableBack()
  const { activeSchoolId } = useActiveSchool()
  const access = useSchedulingAccess(activeSchoolId)

  if (!activeSchoolId) {
    return (
      <SettingsFrame title={t('timetable.title')} width="narrow" back={back}>
        <InlineAlert variant="info">{t('timetable.noSchool')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (!access.isLeader) {
    return (
      <SettingsFrame title={t('timetable.title')} width="narrow" back={back}>
        <InlineAlert variant="info">{t('errors.timetableScope')}</InlineAlert>
      </SettingsFrame>
    )
  }
  return <SchoolTimetable schoolId={activeSchoolId} back={back} />
}

export function SchoolTimetable({ schoolId, back }: { schoolId: string; back: MobilePageBack }) {
  const { t, i18n } = useTranslation('scheduling')
  const { t: ts } = useTranslation('settings')
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  // Any day, not only today (#1051): `?date=` in the URL, so a chosen day survives a reload or a shared link.
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { date?: string }
  const day = search.date ?? today
  const setDay = (next: string) => void navigate({ to: '.', search: next === today ? {} : { date: next }, replace: true } as never)
  const query = useSchoolTimetable(schoolId, day)
  const profile = useShiftProfile(schoolId, day)
  const gradeNames = useSchoolEnabledGradeOptions(schoolId)
  const shifts = useMemo(
    () => shiftRows(profile.data).map((row) => ({ ...row, label: row.grades.map((g) => ownGradeName(gradeNames.labels, g, i18n.language) ?? gradeLabel(ts, g)).join(', ') })),
    [profile.data, gradeNames.labels, i18n.language, ts],
  )
  const n = (value: number) => localDigits(value, i18n.language)
  const clock = (time: string) => clock12(time, i18n.language)
  const date = formatSchoolDate(day, 'long', { calendar: settings.calendarSystem, language: i18n.language })
  const dayPicker = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('timetable.dayLabel')}>
      <Button variant="outline" size="sm" className="min-h-11" aria-label={t('timetable.prevDay')} onClick={() => setDay(addIsoDays(day, -1))}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </Button>
      <DateInput value={day} onChange={(iso) => iso && setDay(iso)} calendarSystem={settings.calendarSystem} label={t('timetable.dayLabel')} compact today={today} className="w-48" />
      <Button variant="outline" size="sm" className="min-h-11" aria-label={t('timetable.nextDay')} onClick={() => setDay(addIsoDays(day, 1))}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
      {day !== today && (
        <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setDay(today)}>
          {t('timetable.today')}
        </Button>
      )}
    </div>
  )

  const bell = query.data?.pages[0]?.bell ?? null
  const blocks = useMemo(() => timetableBlocks(query.periods), [query.periods])
  const load = useMemo(() => teacherLoadRows(query.teacherLoad), [query.teacherLoad])
  const classes = query.periods.length

  if (query.isLoading) {
    return (
      <SettingsFrame title={t('timetable.title')} lead={date} back={back}>
        <SettingsSkeleton rows={7} />
      </SettingsFrame>
    )
  }

  const failure = query.error ? schedulingErrorKey(query.error) : null
  if (query.isError && failure?.key === 'scheduling:errors.timetableScope') {
    return (
      <SettingsFrame title={t('timetable.title')} width="narrow" back={back}>
        <InlineAlert variant="info">{t('errors.timetableScope')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (query.isError) {
    return (
      <SettingsFrame title={t('timetable.title')} lead={date} back={back}>
        <ErrorState
          size="card"
          title={t('timetable.loadFailed')}
          description={schedulingErrorMessage(query.error, t)}
          action={<Button variant="secondary" onClick={() => void query.refetch()}>{t('common:tryAgain')}</Button>}
        />
      </SettingsFrame>
    )
  }

  return (
    <SettingsFrame title={t('timetable.title')} lead={date} back={back}>
      <div className="flex flex-col gap-4.5">
        {dayPicker}
        {/* With grade groups on different shifts the list below names them; one school bell line would name the wrong one (#1246). */}
        {bell?.name && shifts.length === 0 && (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {bell.name}
            {bell.source && ` · ${t(`day.source.${bell.source}`)}`}
          </p>
        )}
        {shifts.length > 0 && (
          <GroupedList header={t('timetable.shifts.title')} footer={t('timetable.shifts.footer')}>
            {shifts.map((row) => (
              <ListRow key={row.key} title={row.shift} subtitle={row.label} accessory="none" />
            ))}
          </GroupedList>
        )}
        {query.data?.pages[0]?.coverUnavailable && <InlineAlert variant="info">{t('timetable.coverUnavailable')}</InlineAlert>}

        {blocks.length === 0 ? (
          <InlineAlert variant="info">{query.data?.pages[0]?.isSchoolDay === false ? t('timetable.noSchoolDay') : day === today ? t('timetable.empty') : t('timetable.emptyDay')}</InlineAlert>
        ) : (
          blocks.map((block) => {
            const range = block.start && block.end ? `${clock(block.start)} – ${clock(block.end)}` : null
            return (
              <GroupedList
                key={block.key}
                header={[block.name, range].filter(Boolean).join(' · ')}
                footer={t('timetable.classesInPeriod', { count: block.classes.length, n: n(block.classes.length) })}
              >
                {block.classes.map((period) => {
                  const staff = teacherNames(period)
                  const cover = period.cover
                    ? period.cover.substituteName
                      ? t('timetable.coveredBy', { name: period.cover.substituteName })
                      : t('timetable.covered')
                    : null
                  return (
                    <ListRow
                      key={`${period.sectionId}:${period.classPeriodId}`}
                      title={period.sectionName}
                      subtitle={[period.courseName, staff, period.room].filter(Boolean).join(' · ')}
                      badge={cover ? <StatusBadge tone="info" size="sm">{cover}</StatusBadge> : undefined}
                      accessory="none"
                    />
                  )
                })}
              </GroupedList>
            )
          })
        )}

        {query.hasNextPage && (
          <Button
            variant="secondary"
            className="min-h-11 self-start"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? t('timetable.loadingMore') : t('timetable.showMore', { loaded: n(classes) })}
          </Button>
        )}

        {load.length > 0 && (
          <GroupedList header={t('timetable.load.title')} footer={t('timetable.load.footer')}>
            {load.map((row) => (
              <ListRow
                key={row.staffId}
                title={row.name ?? row.staffId}
                subtitle={
                  row.covering > 0
                    ? `${t('timetable.load.periods', { count: row.periods, n: n(row.periods) })} · ${t('timetable.load.covering', { count: row.covering, n: n(row.covering) })}`
                    : t('timetable.load.periods', { count: row.periods, n: n(row.periods) })
                }
                value={n(row.periods)}
                accessory="none"
              />
            ))}
          </GroupedList>
        )}
      </div>
    </SettingsFrame>
  )
}
