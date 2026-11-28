/**
 * The school year, laid out as a page (SS17): a year switcher with "Plan next
 * year", the year strip, then four steps listed on the left (each with its
 * done / to-do state in words and colour) and the chosen step on the right.
 * On a phone (under 720px) the steps stack above the content.
 *
 * The data, writes and checks are the old AcademicSetupTab's, moved as they
 * were (useYearSetup and the step files beside this one).
 */
import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { Button, Select } from '@edforge/ui'
import type { School } from '@edforge/types'
import { YearStrip, monthsBetween, type CalendarSystem } from '@/components/calendar'
import { yearTitle } from '@/lib/settings/school-year'
import { cn } from '@/lib/utils'
import { STEP_IDS, useYearSetup, type StepId } from './useYearSetup'
import { useYearCalendar } from './useYearCalendar'
import { YearDatesStep } from './YearDatesStep'
import { TermsStep } from './TermsStep'
import { HolidaysStep } from './HolidaysStep'
import { SchoolDayStep } from './SchoolDayStep'
import { ActivateConfirmModal, CreateAcademicYearModal, EditAcademicYearModal } from './YearModals'

export interface SchoolYearSetupProps {
  schoolId: string
  school?: School
  /** Organization admins may rebuild the calendar. */
  isAdmin?: boolean
  /** The step in the URL (`?step=`); anything else falls back to the first step not done. */
  step?: string
  onStepChange?: (step: StepId) => void
}

const isStep = (s: unknown): s is StepId => typeof s === 'string' && (STEP_IDS as readonly string[]).includes(s)

export function SchoolYearSetup({ schoolId, school, isAdmin = false, step, onStepChange }: SchoolYearSetupProps) {
  const { t, i18n } = useTranslation('settings')
  const tr = (key: string, options?: Record<string, unknown>) => String(t(key, options))
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  const settings = useSchoolSettings()
  const today = schoolToday(settings?.timezone)

  const [pickedYearId, setPickedYearId] = useState<string | null>(null)
  const setup = useYearSetup(schoolId, school, pickedYearId)
  const { activeYear, years, schoolCalendarSystem } = setup
  const calendar: CalendarSystem = schoolCalendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'

  // Which step: the URL's, else the first not done (picked once the data is in, so it doesn't jump).
  const [localStep, setLocalStep] = useState<StepId | null>(null)
  const [pinned, setPinned] = useState<StepId | null>(null)
  useEffect(() => {
    if (!pinned && setup.isSettled) setPinned(setup.firstIncomplete)
  }, [pinned, setup.isSettled, setup.firstIncomplete])
  const current: StepId = (isStep(step) ? step : null) ?? localStep ?? pinned ?? setup.firstIncomplete
  const goTo = (id: StepId) => {
    setLocalStep(id)
    onStepChange?.(id)
  }

  // The year strip and the month view share one month.
  const yearId = activeYear?.yearId || activeYear?.id || ''
  const start = activeYear?.startDate?.split('T')[0] as string | undefined
  const end = activeYear?.endDate?.split('T')[0] as string | undefined
  const months = start && end ? monthsBetween(start, end, calendar) : []
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const month =
    months.find((m) => m.key === selectedMonth) ?? months.find((m) => today >= m.firstDay && today <= m.lastDay) ?? months[0] ?? null
  const { terms, marks } = useYearCalendar(schoolId, yearId, calendar, { holiday: t('calendar.unnamedHoliday'), event: t('calendar.unnamedEvent') })

  const stepLabel: Record<StepId, string> = {
    dates: t('schoolYearPage.steps.dates'),
    terms: t('schoolYearPage.steps.terms'),
    holidays: t('schoolYearPage.steps.holidays'),
    day: t('schoolYearPage.steps.day'),
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ── Which year, and planning the next one ── */}
      <div className="flex flex-wrap items-end gap-3">
        {years.length > 0 && (
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <Select
              label={t('schoolYearPage.switcher.label')}
              optionalText={null}
              value={yearId}
              onChange={(v) => {
                if (!v) return
                setPickedYearId(v)
                setSelectedMonth(null)
              }}
              options={years.map((y: any) => ({
                value: y.yearId || y.id,
                label: t('schoolYearPage.switcher.option', {
                  year: yearTitle(y, calendar, tr, language),
                  status: t(`academicSetup.status.${y.status}`, { defaultValue: '' }),
                }),
              }))}
            />
          </div>
        )}
        <Button variant="outline" onClick={() => setup.setIsCreateYearOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" /> {t('schoolYearPage.switcher.planNext')}
        </Button>
      </div>

      {/* ── The year at a glance ── */}
      {start && end && (
        <YearStrip
          start={start}
          end={end}
          calendar={calendar}
          terms={terms}
          marks={marks}
          today={today}
          language={language}
          selectedMonth={month?.key}
          onSelectMonth={(key) => {
            setSelectedMonth(key)
            goTo('holidays')
          }}
          label={yearTitle(activeYear ?? null, calendar, tr, language)}
        />
      )}

      {/* ── Steps on the left, the chosen step on the right ── */}
      <div className="flex flex-col gap-5 min-[720px]:flex-row min-[720px]:items-start">
        <nav aria-label={t('schoolYearPage.stepsLabel')} className="min-[720px]:sticky min-[720px]:top-0 min-[720px]:w-64 min-[720px]:flex-none">
          <ol className="m-0 flex list-none flex-col gap-1 rounded-xl border border-[rgb(var(--border-subtle))] bg-[rgb(var(--background-primary))] p-2">
            {setup.steps.map((s, i) => {
              const selected = s.id === current
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    data-step={s.id}
                    aria-current={selected ? 'step' : undefined}
                    onClick={() => goTo(s.id)}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm',
                      'focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]',
                      selected
                        ? 'bg-[rgb(var(--crayon-teal-soft))] font-semibold text-[rgb(var(--text-primary))]'
                        : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary))]',
                    )}
                  >
                    {s.completed ? (
                      <CheckCircle2 className="h-5 w-5 flex-none text-[rgb(var(--crayon-teal-ink))]" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5 flex-none text-[rgb(var(--crayon-gold-ink))]" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{t('schoolYearPage.stepNumber', { n: localDigits(String(i + 1), language) })} </span>
                      {stepLabel[s.id]}
                    </span>
                    <span
                      data-testid={`step-state-${s.id}`}
                      className={cn(
                        'flex-none rounded-full px-2 py-0.5 text-xs font-semibold',
                        s.completed
                          ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]'
                          : 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
                      )}
                    >
                      {s.completed ? t('schoolYearPage.state.done') : t('schoolYearPage.state.todo')}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        <section aria-label={stepLabel[current]} className="min-w-0 flex-1">
          {current === 'dates' && (
            <YearDatesStep
              schoolId={schoolId}
              years={years}
              isLoading={setup.yearsLoading}
              calendarSystem={schoolCalendarSystem}
              currentYear={setup.currentYear}
              driftedActiveYear={setup.driftedActiveYear}
              onCreateYear={() => setup.setIsCreateYearOpen(true)}
              onEditYear={(year: any) => setup.setYearToEdit(year)}
              onActivateYear={(year: any) => setup.setYearToActivate(year)}
              onSetCurrentYear={setup.requestSetCurrent}
              setCurrentPending={setup.setCurrentYearMutation.isPending}
            />
          )}
          {current === 'terms' && (
            <TermsStep
              schoolId={schoolId}
              activeYear={activeYear}
              sessions={setup.sessions}
              isNepal={setup.localeDefaults.isNepal}
              calendarSystem={schoolCalendarSystem}
            />
          )}
          {current === 'holidays' && (
            <HolidaysStep
              schoolId={schoolId}
              activeYear={activeYear}
              calendarStats={setup.calendarStats}
              localeDefaults={setup.localeDefaults}
              calendar={calendar}
              months={months}
              month={month}
              onSelectMonth={setSelectedMonth}
              terms={terms}
              marks={marks}
              today={today}
              language={language}
              isAdmin={isAdmin}
            />
          )}
          {current === 'day' && (
            <SchoolDayStep
              schoolId={schoolId}
              bellSchedules={setup.bellSchedules}
              activeYear={activeYear}
              calendarSystem={schoolCalendarSystem}
            />
          )}
        </section>
      </div>

      {/* Academic Year Modals */}
      <CreateAcademicYearModal
        isOpen={setup.isCreateYearOpen}
        onClose={() => setup.setIsCreateYearOpen(false)}
        onSubmit={(data) => setup.createYearMutation.mutate(data)}
        isLoading={setup.createYearMutation.isPending}
        schoolId={schoolId}
        calendarSystem={schoolCalendarSystem}
      />
      <EditAcademicYearModal
        isOpen={!!setup.yearToEdit}
        year={setup.yearToEdit}
        onClose={() => setup.setYearToEdit(null)}
        onSubmit={(data) => {
          const yid = setup.yearToEdit?.yearId || setup.yearToEdit?.id
          if (yid) setup.updateYearMutation.mutate({ yearId: yid, data })
        }}
        isLoading={setup.updateYearMutation.isPending}
        calendarSystem={schoolCalendarSystem}
      />
      <ActivateConfirmModal
        isOpen={!!setup.yearToActivate}
        year={setup.yearToActivate}
        onClose={() => setup.setYearToActivate(null)}
        onConfirm={() => {
          const yid = setup.yearToActivate?.yearId || setup.yearToActivate?.id
          if (yid) setup.activateYearMutation.mutate(yid)
        }}
        isLoading={setup.activateYearMutation.isPending}
        calendarSystem={schoolCalendarSystem}
      />
    </div>
  )
}
