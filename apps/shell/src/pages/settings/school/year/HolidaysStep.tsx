/**
 * Step 3, Holidays and events: the year's calendar a month at a time
 * (MonthGrid, paired with the YearStrip above), holidays in gold (school
 * closed) and events in blue (school open). "Add holiday or event" opens the
 * multi-day dialog; a day picked in the month can be changed on its own.
 * Rebuild sits under the calendar as a red link, organization admins only,
 * on the open year only. The calendar's first build, its counts, the
 * multi-day list and the holiday list moved here as they were.
 */
import { useState, useEffect, useMemo, type MouseEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { CalendarPlus, PencilLine } from 'lucide-react'
import { Button, Select } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { calendarKeys, useCalendarDates, useUpdateCalendarDate, useGenerateCalendar, useLocaleHolidays } from '@/hooks/useCalendar'
import { useIsPabson } from '@/lib/settings/archetype'
import { HolidaysPanel } from '@/components/settings/academic-setup/HolidaysPanel'
import type { useLocaleDefaults } from '@/hooks/useLocaleDefaults'
import { type DayOfWeek, dayToIndex } from '@/utils/localeDefaults'
import { DAY_TYPE_LEGEND_CHIPS } from '@/components/calendar/event-types'
import { BlocksPanel } from '@/components/calendar/BlocksPanel'
import { BlockDrawer } from '@/components/calendar/BlockDrawer'
import { MonthGrid, type CalendarMark, type CalendarMonth, type CalendarSystem, type CalendarTerm } from '@/components/calendar'
import { RebuildCalendarLink } from '@/components/settings/RebuildCalendarCard'
import { DateEditPanel } from './DateEditPanel'
import { DAY_LABELS, yearName } from './shared'

export interface HolidaysStepProps {
  schoolId: string
  activeYear: any
  calendarStats: any
  localeDefaults: ReturnType<typeof useLocaleDefaults>
  /** The school's calendar, for the month view. */
  calendar: CalendarSystem
  months: CalendarMonth[]
  month: CalendarMonth | null
  onSelectMonth: (key: string) => void
  terms: CalendarTerm[]
  marks: CalendarMark[]
  today: string
  language: string
  /** Organization admins rebuild the calendar (server rule). */
  isAdmin: boolean
}

export function HolidaysStep({ schoolId, activeYear, calendarStats, localeDefaults, calendar, months, month, onSelectMonth, terms, marks, today, language, isAdmin }: HolidaysStepProps) {
  const { t, i18n } = useTranslation('settings')
  const isPabson = useIsPabson()
  const canCreateSchedule = usePermission('create', 'scheduling', schoolId)
  const canDeleteSchedule = usePermission('delete', 'scheduling', schoolId)
  const [weekendOption, setWeekendOption] = useState(
    localeDefaults.weekendDays.length === 1 ? 'sat' : 'sat-sun'
  )
  const [calSchoolDays, setCalSchoolDays] = useState<number[]>(localeDefaults.schoolDayIndices)
  const [localeCountry, setLocaleCountry] = useState(localeDefaults.isNepal ? 'NP' : 'US')
  const [showConfirm, setShowConfirm] = useState(false)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [showGenPanel, setShowGenPanel] = useState(false)
  const [generationWarnings, setGenerationWarnings] = useState<string[]>([])

  const generateCalendar = useGenerateCalendar(schoolId)

  const yearLabel = yearName(activeYear, calendar) || t('schoolCalendar.academicYearFallback')
  const dateLocale = i18n.language === 'ne' ? 'ne-NP' : 'en-US'
  const totalDays = (calendarStats as any)?.totalDays || 0
  const instructionalDays = (calendarStats as any)?.instructionalDays || 0
  const holidays = (calendarStats as any)?.holidays || 0
  const calendarExists = totalDays > 0

  const yearId = activeYear?.yearId || activeYear?.id
  const startDate = activeYear?.startDate?.split('T')[0]
  const endDate = activeYear?.endDate?.split('T')[0]

  // Fetch locale holidays from backend for calendar generation
  const localeCode = localeDefaults.isNepal ? 'np' : ''
  const { data: localeHolidayData } = useLocaleHolidays(
    schoolId,
    localeCode,
    startDate || '',
    endDate || '',
    !!localeCode && !!startDate && !!endDate,
  )
  const localeHolidays = localeHolidayData?.holidays || []

  // Show gen panel by default when no calendar exists
  useEffect(() => {
    if (!calendarExists) setShowGenPanel(true)
  }, [calendarExists])

  // Fetch calendar dates when calendar has been generated
  const { data: calendarDatesData } = useCalendarDates(schoolId, {
    academicYearId: yearId || '',
    limit: 400,
  }, calendarExists && !!yearId)

  const calendarDates = useMemo(() => {
    if (!calendarDatesData) return []
    const items = (calendarDatesData as any)?.items || (calendarDatesData as any)?.data || []
    return Array.isArray(items) ? items : Array.isArray(calendarDatesData) ? calendarDatesData : []
  }, [calendarDatesData])

  // Build lookup map: date string -> calendar date entry
  const dateMap = useMemo(() => {
    const map = new Map<string, any>()
    calendarDates.forEach((d: any) => {
      const key = d.date?.split('T')[0]
      if (key) map.set(key, d)
    })
    return map
  }, [calendarDates])

  const updateCalendarDate = useUpdateCalendarDate(schoolId)

  const handleGenerate = () => {
    if (!yearId || !startDate || !endDate) return
    const schoolDays = calSchoolDays.map(i => {
      const days: DayOfWeek[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
      return days[i]
    })
    generateCalendar.mutate(
      {
        yearId,
        data: {
          academicYearId: yearId,
          startDate,
          endDate,
          mode: 'replace',
          includeWeekends: false,
          schoolDays,
          holidays: localeHolidays.length > 0
            ? localeHolidays.map(h => ({ date: h.date, name: h.name, eventType: h.eventType as any }))
            : undefined,
        },
      },
      {
        onSuccess: (result) => {
          setShowConfirm(false)
          setShowGenPanel(false)
          setGenerationWarnings(result.warnings || [])
          refreshMarks()
        },
      }
    )
  }

  const toggleCalDay = (idx: number) => {
    setCalSchoolDays(prev =>
      prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx].sort()
    )
  }

  // The month view reads its own copy of the year's days; refresh it after a change here.
  const queryClient = useQueryClient()
  const refreshMarks = () => {
    void queryClient.invalidateQueries({ queryKey: calendarKeys.dates(schoolId) })
  }

  // "Add holiday or event" opens the multi-day dialog the list below uses.
  const [addOpen, setAddOpen] = useState(false)

  // The day last picked in the month view, so it can be changed on its own.
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const onGridClick = (event: MouseEvent<HTMLDivElement>) => {
    const day = (event.target as HTMLElement).closest?.('[data-day]')?.getAttribute('data-day')
    if (day) setPickedDay(day)
  }
  const pickedInMonth = pickedDay && month && pickedDay >= month.firstDay && pickedDay <= month.lastDay ? pickedDay : null
  const monthIndex = month ? months.findIndex((m) => m.key === month.key) : -1
  const canRebuild = isAdmin && activeYear?.status === 'active'

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('schoolYearPage.steps.holidays')}</h2>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
            {t('schoolCalendar.subtitle', { year: yearLabel })}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          {calendarExists ? (
            canCreateSchedule && yearId && startDate && endDate && (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <CalendarPlus className="w-4 h-4" aria-hidden="true" /> {t('schoolYearPage.holidays.add')}
              </Button>
            )
          ) : (
            <Button
              size="sm"
              onClick={() => setShowGenPanel(true)}
              disabled={!yearId || generateCalendar.isPending}
            >
              {t('schoolCalendar.generate.title')}
            </Button>
          )}
        </div>
      </div>

      {/* Calendar Stats */}
      <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl mb-3">
        <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-3 sm:gap-2">
          <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg px-3 py-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))] mb-1">
              {t('academicSetup.steps.years')}
            </p>
            <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">{yearLabel}</p>
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
              {t('schoolCalendar.stats.daysElapsed', { passed: 0, total: totalDays })}
            </p>
          </div>
          <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg px-3 py-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))] mb-1">
              {t('schoolCalendar.stats.instructionalDays')}
            </p>
            <p className="text-xl font-semibold text-[rgb(var(--tint-ink))]">{instructionalDays}</p>
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
              {t('schoolCalendar.stats.instructionalProgress', { completed: 0, remaining: instructionalDays })}
            </p>
          </div>
          <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg px-3 py-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))] mb-1">
              {t('schoolCalendar.stats.holidays')}
            </p>
            <p className="text-xl font-semibold text-[rgb(var(--state-warning-fg))]">{holidays}</p>
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
              {holidays === 0
                ? t('schoolCalendar.stats.noHolidays')
                : t('academicSetup.calendar.scheduledCount', { count: holidays })}
            </p>
          </div>
        </div>
      </div>

      {/* Generation Warnings */}
      {generationWarnings.length > 0 && (
        <div className="mb-3 space-y-1.5">
          {generationWarnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border)/0.35)] rounded-lg p-2.5 text-xs text-[rgb(var(--state-warning-fg))] leading-relaxed">
              <span className="shrink-0 mt-0.5">&#9888;</span>
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* The month, paired with the year strip above. */}
      {calendarExists && month && (
        <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-subtle))] rounded-xl p-3.5 mb-3" onClickCapture={onGridClick}>
          <MonthGrid
            month={month}
            calendar={calendar}
            weekStartsOn={localeDefaults.regional?.defaultWeekStartsOn ?? 'sunday'}
            terms={terms}
            marks={marks}
            today={today}
            language={language}
            onPrev={monthIndex > 0 ? () => onSelectMonth(months[monthIndex - 1].key) : undefined}
            onNext={monthIndex >= 0 && monthIndex < months.length - 1 ? () => onSelectMonth(months[monthIndex + 1].key) : undefined}
            footer={
              <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-subtle))] pt-3">
                {pickedInMonth && dateMap.has(pickedInMonth) ? (
                  <Button size="sm" variant="outline" className="self-start" onClick={() => setSelectedDate(pickedInMonth)}>
                    <PencilLine className="w-4 h-4" aria-hidden="true" />
                    {t('schoolYearPage.holidays.changeDay', { date: formatSchoolDate(pickedInMonth, 'medium', { calendar, language }) })}
                  </Button>
                ) : (
                  <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{t('schoolYearPage.holidays.pickDay')}</p>
                )}
                {canRebuild && <RebuildCalendarLink schoolId={schoolId} isPabson={isPabson} />}
              </div>
            }
          />
        </div>
      )}

      {/* Inline Date Edit Panel */}
      {selectedDate && dateMap.has(selectedDate) && (
        <DateEditPanel
          dateEntry={dateMap.get(selectedDate)}
          onClose={() => setSelectedDate(null)}
          /* Sprint C4-FE — onSave now receives the full encoded
             CalendarEvent (eventType + optional audience/category/
             description) from the curated dropdown. Passes through
             as-is to the calendarEvents[0] in the PATCH payload. */
          onSave={(event, isInstructional) => {
            updateCalendarDate.mutate(
              {
                date: selectedDate,
                data: {
                  calendarEvents: [
                    {
                      eventType: event.eventType,
                      isAllDay: event.isAllDay ?? true,
                      ...(event.description ? { description: event.description } : {}),
                      ...(event.audience ? { audience: event.audience } : {}),
                      ...(event.category ? { category: event.category } : {}),
                    } as any,
                  ],
                  isInstructionalDay: isInstructional,
                },
              },
              { onSuccess: () => { setSelectedDate(null); refreshMarks() } }
            )
          }}
          isSaving={updateCalendarDate.isPending}
          calendarSystem={localeDefaults.calendarSystem}
        />
      )}

      {calendarExists && yearId && startDate && endDate && (
        <BlockDrawer
          open={addOpen}
          onClose={() => { setAddOpen(false); refreshMarks() }}
          schoolId={schoolId}
          academicYearId={yearId}
          academicYearStartDate={startDate}
          academicYearEndDate={endDate}
          calendarSystem={localeDefaults.calendarSystem}
        />
      )}

      {/* Multi-Day Event Blocks (Sprint C4-FE) — operator-self-serve UI for
          Dashain / Tihar / Summer Vacation / exam windows / etc. Gated on
          calendarExists because the AY date range is required for the
          block date pickers' min/max + because a fresh tenant has nothing
          to attach blocks to. */}
      {calendarExists && yearId && startDate && endDate && (
        <BlocksPanel
          schoolId={schoolId}
          academicYearId={yearId}
          academicYearStartDate={startDate}
          academicYearEndDate={endDate}
          calendarSystem={localeDefaults.calendarSystem}
        />
      )}

      {yearId && (
        <HolidaysPanel
          schoolId={schoolId}
          yearId={yearId}
          yearStart={startDate}
          yearEnd={endDate}
          calendarSystem={localeDefaults.calendarSystem}
          canCreate={canCreateSchedule}
          canDelete={canDeleteSchedule}
        />
      )}

      {/*
        Sprint S2.2a — wizard's inline Generate Panel is now FIRST-TIME ONLY.
        When a calendar already exists, the panel won't open from the wizard
        (the Regenerate button was removed). Destructive reset moved to
        Configuration → Danger Zone with typed-confirmation.
        Defense in depth: `showGenPanel && !calendarExists` so even if state
        flips through some other path, the panel stays closed.
      */}
      {showGenPanel && !calendarExists && (
        <div className="bg-[rgba(55,138,221,0.04)] border border-[rgba(55,138,221,0.12)] rounded-xl p-3.5 mb-3">
          <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-1">
            {t('schoolCalendar.generate.title')}
          </h3>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mb-3 leading-relaxed">
            {t('academicSetup.calendar.generateDescription')}
          </p>

          {/* Locale chip — accurate description, no false BS claim */}
          <div className="inline-flex items-center gap-1.5 text-xs text-[rgb(var(--tint-ink))] bg-[rgba(55,138,221,0.08)] border border-[rgba(55,138,221,0.15)] rounded-md px-2 py-1 mb-3">
            {localeDefaults.isNepal
              ? t('academicSetup.calendar.detectedNepal', { count: localeHolidays.length })
              : t('academicSetup.calendar.detectedInternational')}
          </div>

          {/* Locale row */}
          <div className="grid grid-cols-2 phone:grid-cols-1 gap-2.5 mb-3">
            <Select
              label={t('academicSetup.calendar.countryLocale')}
              optionalText={null}
              density="compact"
              value={localeCountry}
              onChange={v => { if (v) setLocaleCountry(v) }}
              options={[
                { value: 'NP', label: t('academicSetup.calendar.localeOptions.nepal') },
                { value: 'US', label: t('academicSetup.calendar.localeOptions.unitedStates') },
                { value: 'IN', label: t('academicSetup.calendar.localeOptions.india') },
                { value: 'custom', label: t('academicSetup.calendar.localeOptions.custom') },
              ]}
            />
            <Select
              label={t('academicSetup.calendar.weekends')}
              optionalText={null}
              density="compact"
              value={weekendOption}
              onChange={v => {
                if (!v) return
                setWeekendOption(v)
                const weekendMap: Record<string, number[]> = {
                  'sat': [6],
                  'sat-sun': [0, 6],
                  'fri-sat': [5, 6],
                  'sun': [0],
                }
                const weekends = weekendMap[v] || [0, 6]
                setCalSchoolDays([0,1,2,3,4,5,6].filter(d => !weekends.includes(d)))
              }}
              options={[
                { value: 'sat', label: t('academicSetup.calendar.weekendOptions.saturday') },
                { value: 'sat-sun', label: t('academicSetup.calendar.weekendOptions.saturdaySunday') },
                { value: 'fri-sat', label: t('academicSetup.calendar.weekendOptions.fridaySaturday') },
                { value: 'sun', label: t('academicSetup.calendar.weekendOptions.sunday') },
              ]}
            />
          </div>

          {/* School days picker */}
          <div className="mb-3">
            <label className="text-xs font-medium text-[rgb(var(--text-tertiary))] mb-1.5 block">
              {t('academicSetup.calendar.schoolDays')}
            </label>
            <div className="flex gap-1.5">
              {DAY_LABELS.map((day, i) => {
                const dayIndex = dayToIndex(day.key)
                const isActive = calSchoolDays.includes(dayIndex)
                return (
                  <button
                    key={`cal-${day.key}-${i}`}
                    onClick={() => toggleCalDay(dayIndex)}
                    className={`w-8 h-8 rounded-lg border text-xs font-semibold flex items-center justify-center transition-all ${
                      isActive
                        ? 'bg-[rgba(55,138,221,0.15)] border-[rgba(55,138,221,0.3)] text-[rgb(var(--tint-ink))]'
                        : 'bg-[rgb(var(--background-tertiary))] border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))]'
                    }`}
                  >
                    {day.short}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-1.5">{localeDefaults.weekendHint}</p>
          </div>

          {/* Preview */}
          {activeYear && (
            <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg p-3 mb-3 text-xs text-[rgb(var(--text-tertiary))] leading-relaxed">
              <strong className="text-[rgb(var(--text-primary))]">{t('academicSetup.calendar.previewLabel')}</strong>{' '}
              {t('academicSetup.calendar.previewRangePrefix')}{' '}
              <strong className="text-[rgb(var(--tint-ink))]">{activeYear.startDate ? new Date(activeYear.startDate).toLocaleDateString(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' }) : '...'}</strong>{' '}
              {t('schoolCalendar.generate.dateRangeMiddle')}{' '}
              <strong className="text-[rgb(var(--tint-ink))]">{activeYear.endDate ? new Date(activeYear.endDate).toLocaleDateString(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' }) : '...'}</strong>
              <br />
              {t('academicSetup.calendar.previewInstructional')}<br />
              {t('academicSetup.calendar.previewWeekends')}<br />
              {localeHolidays.length > 0
                ? <>{t('academicSetup.calendar.previewHolidays', { count: localeHolidays.length, locale: localeDefaults.isNepal ? t('academicSetup.calendar.localeNames.nepal') : t('academicSetup.calendar.localeNames.locale') })}<br /></>
                : <>{t('academicSetup.calendar.previewNoHolidayCalendar')}<br /></>
              }
              {t('schoolCalendar.generate.replaceWarning')}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowGenPanel(false)}
              className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={() => setShowConfirm(true)}
              disabled={!yearId || generateCalendar.isPending}
              className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50 bg-[rgb(var(--action-primary-bg))]"
            >
              {t('schoolCalendar.generate.title')}
            </button>
          </div>
        </div>
      )}

      {/*
        Confirmation dialog. Sprint S2.2a — destructive branch removed.
        Only first-time-create confirmation is reachable from the wizard.
        Regenerate (destructive) is gated behind the Danger Zone on the
        Configuration tab with typed-confirmation.
      */}
      {showConfirm && !calendarExists && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-[rgb(var(--background-overlay)/0.50)] backdrop-blur-sm" onClick={() => setShowConfirm(false)} />
          <div className="relative w-full max-w-md bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-2xl shadow-xl p-5">
            <h3 className="text-sm font-bold text-[rgb(var(--text-primary))] mb-2">
              {t('schoolCalendar.generate.title')}
            </h3>
            <p className="text-xs text-[rgb(var(--text-secondary))] mb-3 leading-relaxed">
              {t('academicSetup.calendar.confirmIntro', { year: yearLabel })}{' '}
              <strong className="text-[rgb(var(--tint-ink))]">
                {startDate ? new Date(startDate).toLocaleDateString(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' }) : '...'}
              </strong>{' '}{t('schoolCalendar.generate.dateRangeMiddle')}{' '}
              <strong className="text-[rgb(var(--tint-ink))]">
                {endDate ? new Date(endDate).toLocaleDateString(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' }) : '...'}
              </strong>.
            </p>
            <div className="space-y-1.5 text-xs text-[rgb(var(--text-tertiary))] mb-4">
              <p>{t('academicSetup.calendar.confirmInstructional')}</p>
              <p>{t('academicSetup.calendar.confirmWeekends')}</p>
              {localeHolidays.length > 0 && (
                <p>{t('academicSetup.calendar.confirmHolidays', { count: localeHolidays.length })}</p>
              )}
              <p>{t('academicSetup.calendar.confirmSessionCounts')}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowConfirm(false)}
                className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleGenerate}
                disabled={generateCalendar.isPending}
                className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50 bg-[rgb(var(--action-primary-bg))]"
              >
                {generateCalendar.isPending
                  ? t('academicSetup.actions.generating')
                  : t('academicSetup.calendar.confirmGenerate')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Day type legend — Sprint S2.8 derives chips from event-types.ts.
          DAY_TYPE_LEGEND_CHIPS automatically excludes server-managed types
          (exam_window) per S2.5 so operators only see types they can pick. */}
      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-xs text-[rgb(var(--text-tertiary))] mr-1">
          {t('academicSetup.calendar.dayTypes')}
        </span>
        {DAY_TYPE_LEGEND_CHIPS.map(dt => (
          <span
            key={dt.label}
            // allow-presentation-style: legend chip colors are data-driven (dt.*)
            className="text-xs font-medium px-1.5 py-0.5 rounded border"
            style={{ background: dt.color, color: dt.text, borderColor: dt.border }}
          >
            {dt.label}
          </span>
        ))}
      </div>
    </div>
  )
}
