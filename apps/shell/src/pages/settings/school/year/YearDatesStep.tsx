/** Step 1, Year dates: the school's years, their dates, which one is current, open or closed. */
import { useTranslation } from '@edforge/i18n'
import { Plus, AlertCircle, Star, CalendarDays, Pin, Info } from 'lucide-react'
import { schoolDateRangeParts } from '@edforge/date-utils'
import { CloseYearButton } from '@/components/year-end/CloseYearButton'
import { yearName } from './shared'

// ============================================================================
// STEP 1: ACADEMIC YEARS
// ============================================================================

export function YearDatesStep({
  schoolId,
  years,
  isLoading,
  calendarSystem,
  currentYear,
  driftedActiveYear,
  onCreateYear,
  onEditYear,
  onActivateYear,
  onSetCurrentYear,
  setCurrentPending,
}: {
  schoolId: string
  years: any[]
  isLoading: boolean
  calendarSystem: string
  currentYear: any | undefined
  driftedActiveYear: any | undefined
  onCreateYear: () => void
  onEditYear: (year: any) => void
  onActivateYear: (year: any) => void
  onSetCurrentYear: (year: any) => void
  setCurrentPending: boolean
}) {
  const { t, i18n } = useTranslation('settings')
  const isBikramSambat = calendarSystem === 'bikram_sambat'
  const yearOptions = years.map((y: any) => ({ id: y.yearId || y.id, name: yearName(y, calendarSystem), status: y.status, startDate: y.startDate, endDate: y.endDate }))

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('schoolYearPage.steps.dates')}</h2>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{t('academicSetup.years.description')}</p>
        </div>
        <button onClick={onCreateYear} className="phone:min-h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1.5 hover:opacity-90 transition-opacity">
          <Plus className="w-3.5 h-3.5" /> {t('academicSetup.actions.newAcademicYear')}
        </button>
      </div>

      {/* Drift callout — surfaces the bug where an AY is active but no year
          is designated `isCurrent=true`, leaving `/academic-years/current`
          to 404 and breaking downstream tabs (attendance, grades, etc.).
          One-click recovery via the inline Set as Current button. */}
      {!currentYear && driftedActiveYear && (
        <div className="flex items-start gap-2.5 bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border)/0.35)] rounded-xl p-3 mb-3">
          <AlertCircle className="w-4 h-4 text-[rgb(var(--state-warning-fg))] flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-[rgb(var(--text-primary))]">
              {t('academicSetup.years.driftTitle', { year: yearName(driftedActiveYear, calendarSystem) })}
            </p>
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
              {t('academicSetup.years.driftDescription')}
            </p>
            <button
              type="button"
              onClick={() => onSetCurrentYear(driftedActiveYear)}
              disabled={setCurrentPending}
              className="phone:min-h-11 mt-2 inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <Star className="w-3 h-3" />
              {t('academicSetup.actions.setAsCurrent')}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 bg-[rgb(var(--background-secondary))] rounded-xl" />
        </div>
      ) : years.length === 0 ? (
        <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl p-10 text-center">
          <CalendarDays className="w-8 h-8 mx-auto mb-3 opacity-40" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[rgb(var(--text-secondary))] mb-1.5">{t('academicSetup.years.emptyTitle')}</h3>
          <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-72 mx-auto leading-relaxed mb-4">
            {t('academicSetup.years.emptyDescription')}
          </p>
          <button onClick={onCreateYear} className="phone:min-h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity">
            + {t('academicSetup.actions.createAcademicYear')}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {years.map((year: any) => {
            const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
              planning: { bg: 'bg-[rgb(var(--state-warning-bg))]', text: 'text-[rgb(var(--state-warning-fg))]', label: t('academicSetup.status.planning') },
              active: { bg: 'bg-[rgb(var(--state-success-bg))]', text: 'text-[rgb(var(--state-success-fg))]', label: t('academicSetup.status.active') },
              completed: { bg: 'bg-[rgb(var(--background-tertiary))]', text: 'text-[rgb(var(--text-tertiary))]', label: t('academicSetup.status.completed') },
            }
            const status = statusConfig[year.status] || statusConfig.planning
            const range = schoolDateRangeParts(year.startDate, year.endDate, 'medium', { calendar: calendarSystem, language: i18n.language, secondary: true })

            return (
              <div key={year.id} className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between border-b border-[rgb(var(--border-primary)/0.2)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[rgba(55,138,221,0.1)] flex items-center justify-center text-sm"><CalendarDays className="w-4 h-4" aria-hidden="true" /></div>
                    <div>
                      <div className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                        {isBikramSambat && year.nameBS ? (
                          <>
                            {year.nameBS}
                            <span className="text-xs text-[rgb(var(--text-tertiary))] font-normal ml-1.5">{yearName(year, calendarSystem)}</span>
                          </>
                        ) : yearName(year, calendarSystem)}
                      </div>
                      <div className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
                        {range ? range.primary : t('academicSetup.years.datesNotSet')}
                        {range?.secondary && <span className="ml-1.5">· {range.secondary}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${status.bg} ${status.text}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {status.label}
                    </span>
                    {/* `Current` pill — designation for downstream reads. */}
                    {year.isCurrent === true && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[rgba(55,138,221,0.12)] text-[rgb(var(--tint-ink))]"
                        title={t('academicSetup.years.currentTooltip')}
                      >
                        <Star className="w-2.5 h-2.5" />
                        {t('academicSetup.badges.current')}
                      </span>
                    )}
                    {/* Drift pill — active but not designated current. */}
                    {year.status === 'active' && year.isCurrent !== true && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]"
                        title={t('academicSetup.years.notCurrentTooltip')}
                      >
                        <AlertCircle className="w-2.5 h-2.5" />
                        {t('academicSetup.badges.notCurrent')}
                      </span>
                    )}
                    <button onClick={() => onEditYear(year)} className="phone:min-h-11 px-2.5 py-1 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] transition-all">
                      {t('common.edit')}
                    </button>
                    {/* Set as Current — operator self-recovery for the
                        drift state. Hidden for the year already current
                        and for completed years (operationally invalid). */}
                    {year.isCurrent !== true && year.status !== 'completed' && (
                      <button
                        onClick={() => onSetCurrentYear(year)}
                        disabled={setCurrentPending}
                        className="phone:min-h-11 px-2.5 py-1 text-xs font-medium rounded-lg border border-[rgba(55,138,221,0.25)] text-[rgb(var(--tint-ink))] hover:bg-[rgba(55,138,221,0.06)] transition-all disabled:opacity-50 inline-flex items-center gap-1"
                        title={t('academicSetup.years.setCurrentTooltip')}
                      >
                        <Star className="w-3 h-3" />
                        {t('academicSetup.actions.setAsCurrent')}
                      </button>
                    )}
                    {year.isCurrent === true && (
                      <CloseYearButton schoolId={schoolId} year={{ id: year.yearId || year.id, name: yearName(year, calendarSystem), status: year.status, startDate: year.startDate, endDate: year.endDate }} years={yearOptions} calendarSystem={calendarSystem} />
                    )}
                    {year.status === 'planning' && (
                      <button onClick={() => onActivateYear(year)} className="phone:min-h-11 px-2.5 py-1 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 transition-opacity">
                        {t('academicSetup.actions.activate')}
                      </button>
                    )}
                  </div>
                </div>
                <div className="px-4 py-2.5">
                  <div className="flex items-start gap-2 bg-[rgba(55,138,221,0.05)] border border-[rgba(55,138,221,0.12)] rounded-lg px-3 py-2 text-xs text-[rgb(var(--tint-ink))]">
                    <Pin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('academicSetup.years.nextStep')}</span>
                  </div>
                </div>
              </div>
            )
          })}

          {/* Info banner */}
          <div className="flex items-start gap-2 bg-[rgba(55,138,221,0.05)] border border-[rgba(55,138,221,0.12)] rounded-lg px-3 py-2.5 text-xs text-[rgb(var(--tint-ink))]">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('academicSetup.years.integrityNote')}</span>
          </div>
        </div>
      )}
    </div>
  )
}
