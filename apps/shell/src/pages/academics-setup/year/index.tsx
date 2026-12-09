/**
 * School year (`/academics/setup/year`, SY-01, plan §3.2): the header's
 * school's year. Desktop is the N4 planner (DesktopPlanner), phones the G5
 * months by term (PhonePlanner). Shown to people who can change the school's
 * schedule (`scheduling:edit`); people who can change the calendar
 * (`calendar:edit`) add and edit terms there (P-8, S5). Close the year opens
 * from the current year's header for people who can promote students or close
 * enrollments (`grades:edit`, `enrollment:edit`). Opened from the phone
 * account sheet, its back reads "‹ Account" and returns there (#760).
 */
import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { formatSchoolDate, localDigits, useSchoolDate } from '@edforge/date-utils'
import { toast } from 'sonner'
import { Button, InlineAlert, MobilePageFrame, useAccountBack } from '@edforge/ui'
import { useActiveSchool, useTenant } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { useShellLayout } from '@/hooks/useShellLayout'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { YearEndFlow } from '@/components/year-end/YearEndFlow'
import { usePlannerData } from './usePlannerData'
import type { YearSearch } from './search'
import { SchoolWeekSheet } from './SchoolWeek'
import { DesktopPlanner } from './DesktopPlanner'
import { PhonePlanner } from './PhonePlanner'
import { TermPanel } from './TermPanel'
import { HolidayPanel } from './HolidayPanel'
import { PublicHolidaysPanel } from './PublicHolidays'
import { OpenYearDialog } from './OpenYear'
import { useYearStatus } from './status'
import { StartYearDialog } from './StartYear'
import { bsYearDates, laterPlanningYear, nextYearAfter } from './nextYear'
import { bsYearOf } from './plan'
import { weekText, yearName, type PlannerProps } from './view'
import type { PlanCalendar } from './plan'

export default function SchoolYearPlannerPage() {
  const search = useSearch({ strict: false }) as YearSearch
  return <Planner search={search} />
}

function Planner({ search }: { search: YearSearch }) {
  const { t, i18n } = useTranslation('calendar')
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const { activeSchoolId } = useActiveSchool()
  const canEdit = usePermission('edit', 'scheduling', activeSchoolId ?? undefined)
  const title = t('year.title')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })

  const message = !activeSchoolId ? t('year.noSchool') : !canEdit ? t('year.noAccess') : null
  if (message) {
    return phone ? (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </MobilePageFrame>
    ) : (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant="info">{message}</InlineAlert>
      </SettingsFrame>
    )
  }
  return <SchoolPlanner key={activeSchoolId} schoolId={activeSchoolId!} search={search} phone={phone} language={i18n.language === 'ne' ? 'ne' : 'en'} />
}

function SchoolPlanner({ schoolId, search, phone, language }: { schoolId: string; search: YearSearch; phone: boolean; language: string }) {
  const { t } = useTranslation('calendar')
  const navigate = useNavigate()
  const { today, calendar: workspaceCalendar } = useSchoolDate()
  const calendar: PlanCalendar = workspaceCalendar === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const isAdmin = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const canEditCalendar = usePermission('edit', 'calendar', schoolId)
  const canPromote = usePermission('edit', 'grades', schoolId)
  const canCloseEnrollment = usePermission('edit', 'enrollment', schoolId)
  const data = usePlannerData(schoolId, calendar, search.year)
  const [changingWeek, setChangingWeek] = useState(false)
  const [addingPublic, setAddingPublic] = useState(false)
  const [openingYear, setOpeningYear] = useState(false)
  const [startingNext, setStartingNext] = useState(false)
  const [closingYear, setClosingYear] = useState(false)
  const { makeCurrent } = useYearStatus(schoolId)
  const { archetype } = useTenant()
  const title = t('year.title')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })

  if (data.isLoading || data.error || !data.year) {
    const alert = data.error ? t('year.loadFailed') : t('year.noYears')
    if (phone) {
      return (
        <MobilePageFrame chrome="pushed" title={title} back={back} state={data.isLoading ? 'loading' : data.error ? 'error' : 'ready'} onRetry={data.retry} errorTitle={alert}>
          <InlineAlert variant="info">{alert}</InlineAlert>
        </MobilePageFrame>
      )
    }
    if (data.isLoading) return <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />
    return (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant={data.error ? 'warning' : 'info'}>{alert}</InlineAlert>
        {/* The phone offers Try again on a failed read; the desktop does too (S13-09, audit X9). */}
        {data.error && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={data.retry}>
            {t('error.retry')}
          </Button>
        )}
      </SettingsFrame>
    )
  }

  const year = data.year
  const openYear = data.years.find((y) => y.status === 'active')
  const days = data.config?.schoolDays?.length ? [...data.config.schoolDays] : (data.ledger?.schoolWeek ?? [])
  const locked = openYear ? t('year.week.locked', { year: yearName(openYear, calendar, language) }) : null
  const setSearch = (next: Partial<YearSearch>) =>
    void navigate({ to: '/academics/setup/year', search: (prev: YearSearch) => ({ ...prev, ...next }), replace: true } as never)
  // A closed year's terms and holidays stay as they were.
  const writable = canEditCalendar && year.status !== 'completed' && year.status !== 'archived'
  // Close the year runs on the current year only, as it did on the old planner.
  const closable = (canPromote || canCloseEnrollment) && year.isCurrent === true && year.status !== 'completed' && year.status !== 'archived'
  const editing = writable && search.select?.startsWith('term:') ? search.select.slice(5) : null
  const editedTerm = editing && editing !== 'new' ? (data.terms.find((term) => term.id === editing) ?? null) : null
  const editingHoliday = writable && search.select?.startsWith('holiday:') ? search.select.slice(8) : null
  const editedHoliday = editingHoliday && editingHoliday !== 'new' ? (data.holidays.find((h) => h.holidayId === editingHoliday) ?? null) : null
  // Nepal's public holidays come from the seed list for the year's BS year (PABSON unless the workspace says otherwise).
  const seedYear = calendar === 'bikram_sambat' ? bsYearOf(year) : null
  // The year after the latest: 2084 runs from 1 Baishakh 2084 (2027-04-14).
  const next = writable ? nextYearAfter(data.years, year, calendar) : null
  // With a later year already in planning there is no Start: the planner opens that year instead.
  const planning = next ? null : laterPlanningYear(data.years, year)
  const nextName = next
    ? next.bsYear
      ? localDigits(String(next.bsYear), language)
      : yearName({ name: '', startDate: shiftYear(year.startDate), endDate: shiftYear(year.endDate) }, calendar, language)
    : ''

  const props: PlannerProps = {
    schoolId,
    years: data.years,
    year,
    title: t('year.yearTitle', { year: yearName(year, calendar, language) }),
    months: data.months,
    terms: data.terms,
    holidays: data.holidays,
    holidaysRead: data.holidaysRead,
    ledger: data.ledger,
    ledgerFailed: data.ledgerFailed,
    names: data.names,
    today,
    calendar,
    language,
    search,
    setSearch,
    week: { days, text: weekText(days, language, t), locked, canChange: isAdmin && !locked },
    onChangeWeek: () => setChangingWeek(true),
    write: writable
      ? {
          editTerm: (id) => setSearch({ select: `term:${id}` }),
          editHoliday: (id) => setSearch({ select: `holiday:${id}` }),
          addPublicHolidays: seedYear ? () => setAddingPublic(true) : null,
          openYear: year.status === 'planning' ? () => setOpeningYear(true) : null,
          opensFrom: year.status === 'planning' && today < year.startDate.slice(0, 10) ? formatSchoolDate(year.startDate, 'long', { calendar, language }) : null,
          makeCurrent:
            year.status === 'active' && !year.isCurrent
              ? () =>
                  makeCurrent.mutate(year, {
                    onSuccess: () => toast.success(t('year.open.madeCurrent', { year: yearName(year, calendar, language) })),
                    onError: () => toast.error(t('year.open.notCurrent', { year: yearName(year, calendar, language) })),
                  })
              : null,
          startNext: next
            ? {
                name: nextName,
                starts: next.bsYear ? formatSchoolDate(bsYearDates(next.bsYear).start, 'long', { calendar, language, secondary: true }) : null,
                start: () => setStartingNext(true),
              }
            : null,
        }
      : null,
    closeYear: closable ? () => setClosingYear(true) : null,
    nextPlanning: planning ? { name: yearName(planning, calendar, language), show: () => setSearch({ year: planning.id, select: undefined }) } : null,
  }
  const yearOption = (y: (typeof data.years)[number]) => ({ id: y.id, name: yearName(y, calendar, language), status: y.status ?? '', startDate: y.startDate, endDate: y.endDate })
  return (
    <>
      {phone ? <PhonePlanner {...props} /> : <DesktopPlanner {...props} />}
      {editing && (editing === 'new' || editedTerm) && (
        <TermPanel
          schoolId={schoolId}
          year={year}
          term={editedTerm}
          terms={data.terms}
          ledger={data.ledger}
          calendar={calendar}
          language={language}
          today={today}
          onClose={() => setSearch({ select: undefined })}
        />
      )}
      {editingHoliday && (editingHoliday === 'new' || editedHoliday) && (
        <HolidayPanel
          schoolId={schoolId}
          year={year}
          holiday={editedHoliday}
          holidays={data.holidays}
          ledger={data.ledger}
          calendar={calendar}
          language={language}
          today={today}
          onClose={() => setSearch({ select: undefined })}
        />
      )}
      {openingYear && writable && year.status === 'planning' && (
        <OpenYearDialog
          schoolId={schoolId}
          year={year}
          openYear={openYear ?? null}
          today={today}
          calendar={calendar}
          language={language}
          onClose={() => setOpeningYear(false)}
        />
      )}
      {closingYear && closable && (
        <YearEndFlow
          schoolId={schoolId}
          year={yearOption(year)}
          years={data.years.map(yearOption)}
          calendarSystem={calendar}
          canPromote={canPromote}
          canClose={canCloseEnrollment}
          onClose={() => setClosingYear(false)}
        />
      )}
      {startingNext && next && (
        <StartYearDialog
          schoolId={schoolId}
          next={next}
          name={nextName}
          archetype={archetype ?? 'PABSON'}
          calendar={calendar}
          language={language}
          showYear={(id) => setSearch({ year: id, select: undefined })}
          onClose={() => setStartingNext(false)}
        />
      )}
      {addingPublic && writable && seedYear && (
        <PublicHolidaysPanel
          schoolId={schoolId}
          year={year}
          bsYear={seedYear}
          archetype={archetype ?? 'PABSON'}
          holidays={data.holidays}
          calendar={calendar}
          language={language}
          onClose={() => setAddingPublic(false)}
        />
      )}
      {props.week.canChange && (
        <SchoolWeekSheet
          schoolId={schoolId}
          days={days}
          open={changingWeek}
          onClose={() => setChangingWeek(false)}
          lockNote={year.status === 'planning' ? t('year.week.lockOnce', { year: yearName(year, calendar, language) }) : null}
        />
      )}
    </>
  )
}

/** The same day a year later, for a Gregorian year's name. */
function shiftYear(iso: string): string {
  const day = iso.slice(0, 10)
  return `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`
}
