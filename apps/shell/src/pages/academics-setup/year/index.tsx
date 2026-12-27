/**
 * School year (`/academics/setup/year`, SET-B2): the DeskYear board on tablet
 * and desktop, PhoneYear and its year at a glance on phones, on the S5 year
 * engine (usePlannerData, terms, holidays, status, nextYear, SchoolWeek).
 * Shown to people who can change the school's schedule (`scheduling:edit`);
 * people who can change the calendar (`calendar:edit`) add and edit terms and
 * holidays, edit the year and start the next one. Close year… asks for the
 * year typed (tier 3), then opens the promote-and-close flow, for people who
 * can promote students or close enrollments (`grades:edit`, `enrollment:edit`).
 * Opened from the phone account sheet, its back reads "‹ Account" (#760).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Archive, CalendarDays, Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { formatSchoolDate, localDigits, useSchoolDate } from '@edforge/date-utils'
import { toast } from 'sonner'
import { Button, InlineAlert, MobilePageFrame, useAccountBack, useConfirm, useBreakpoint } from '@edforge/ui'
import { useActiveSchool, useTenant } from '@/lib/shell-context'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { useAuthStore } from '@/stores/auth.store'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { YearEndFlow } from '@/components/year-end/YearEndFlow'
import { usePlannerData } from './usePlannerData'
import type { YearSearch } from './search'
import { SchoolWeekSheet } from './SchoolWeek'
import { DeskYear } from './DeskYear'
import { PhoneYear } from './PhoneYear'
import { TermPanel } from './TermPanel'
import { HolidayPanel } from './HolidayPanel'
import { PublicHolidaysPanel } from './PublicHolidays'
import { OpenYearDialog } from './OpenYear'
import { EditYearPanel } from './EditYear'
import { useYearStatus } from './status'
import { StartYearDialog } from './StartYear'
import { FirstYearForm } from './FirstYear'
import { bsYearDates, laterPlanningYear, nextYearAfter } from './nextYear'
import { bsYearOf } from './plan'
import { yearDayInputs } from './yearMarks'
import { openDaysText, weekText, yearName, type PlannerProps } from './view'
import { SchoolDaysSheet } from './SchoolDaysSheet'
import type { PlanCalendar } from './plan'

export default function SchoolYearPlannerPage() {
  const search = useSearch({ strict: false }) as YearSearch
  return <Planner search={search} />
}

function Planner({ search }: { search: YearSearch }) {
  const { t, i18n } = useTranslation('calendar')
  const layout = useBreakpoint()
  const phone = layout === 'phone'
  const { activeSchoolId } = useActiveSchool()
  const canEdit = useSchedulingAccess(activeSchoolId).canEditBell
  const title = t('year.title')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })

  const message = !activeSchoolId ? t('year.noSchool') : !canEdit ? t('year.noAccess') : null
  if (message) {
    return phone ? (
      <MobilePageFrame chrome="pushed" title={title} titleDisplay="hidden" back={back}>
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
  const { canEditCalendar } = useSchedulingAccess(schoolId)
  const canPromote = usePermission('edit', 'enrollment', schoolId)
  const canCloseEnrollment = usePermission('edit', 'enrollment', schoolId)
  const data = usePlannerData(schoolId, calendar, search.year)
  const [changingWeek, setChangingWeek] = useState(false)
  const { activeSchool } = useActiveSchool()
  const [addingPublic, setAddingPublic] = useState(false)
  const [openingYear, setOpeningYear] = useState(false)
  const [startingNext, setStartingNext] = useState(false)
  const [closingYear, setClosingYear] = useState(false)
  const [editingYear, setEditingYear] = useState(false)
  const { confirm, sheet } = useConfirm()
  const { makeCurrent } = useYearStatus(schoolId)
  const { archetype } = useTenant()
  const title = t('year.title')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })

  const cachedBells = useBellSchedules(schoolId, false).data
  const days = useMemo(() => {
    const bellNames = new Map((cachedBells?.items ?? []).map((b) => [b.bellScheduleId, b.bellScheduleName]))
    return yearDayInputs({ ledger: data.ledger, dates: data.dates, blocks: data.blocks, terms: data.terms, bellNames })
  }, [data.ledger, data.dates, data.blocks, data.terms, cachedBells])

  if (data.isLoading || data.error) {
    const alert = t('year.loadFailed')
    if (phone) {
      return (
        <MobilePageFrame chrome="pushed" title={title} titleDisplay="hidden" back={back} state={data.isLoading ? 'loading' : 'error'} onRetry={data.retry} errorTitle={alert}>
          {null}
        </MobilePageFrame>
      )
    }
    if (data.isLoading) return <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />
    return (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant="warning">{alert}</InlineAlert>
        <Button variant="secondary" size="sm" className="mt-3" onClick={data.retry}>
          {t('error.retry')}
        </Button>
      </SettingsFrame>
    )
  }

  // The week is saved whole, so it is changed only once the saved one has been read.
  const weekRead = data.config !== undefined
  const weekNow = data.config?.schoolDays?.length ? [...data.config.schoolDays] : []
  const setView = (view: YearSearch['view']) =>
    void navigate({ to: '/academics/setup/year', search: (prev: YearSearch) => ({ ...prev, view, select: undefined }), replace: true } as never)

  if (search.view === 'start' && canEditCalendar) {
    return (
      <FirstYearForm
        schoolId={schoolId}
        years={data.years}
        week={weekNow}
        canChangeWeek={isAdmin && weekRead && !data.years.some((y) => y.status === 'active')}
        archetype={archetype ?? 'PABSON'}
        calendar={calendar}
        language={language}
        today={today}
        phone={phone}
        onCancel={() => setView(undefined)}
        onStarted={(id) => void navigate({ to: '/academics/setup/year', search: { year: id }, replace: true } as never)}
      />
    )
  }

  if (!data.year) {
    // No year at all (the server's NO_CURRENT_AY): the first-run entry into the Start a school year form.
    const startYear = canEditCalendar ? () => setView('start') : null
    const empty = (
      <div className="mx-auto mt-14 flex max-w-sm flex-col items-center gap-3 px-6 text-center">
        <CalendarDays aria-hidden="true" className="h-10 w-10 text-[rgb(var(--area-academics-ink))]" />
        <h2 className="m-0 text-[1.375rem] font-bold leading-7 text-[rgb(var(--text-primary))]">{t('year.firstRun.title')}</h2>
        <p className="m-0 text-[0.9375rem] leading-[1.375rem] text-[rgb(var(--text-secondary))]">{t('year.firstRun.body')}</p>
        {startYear && !phone && (
          <Button className="mt-2 min-h-11" onClick={startYear}>
            <Check className="h-4.5 w-4.5" aria-hidden="true" />
            {t('year.firstRun.start')}
          </Button>
        )}
      </div>
    )
    return phone ? (
      <MobilePageFrame chrome="pushed" title={title} titleDisplay="hidden" back={back} primaryAction={startYear ? { label: t('year.firstRun.start'), icon: Check, onPress: startYear } : undefined}>
        {empty}
      </MobilePageFrame>
    ) : (
      <SettingsFrame title={title} width="narrow">
        {empty}
      </SettingsFrame>
    )
  }

  const year = data.year
  const openYear = data.years.find((y) => y.status === 'active')
  const weekDays = data.config?.schoolDays?.length ? [...data.config.schoolDays] : (data.ledger?.schoolWeek ?? [])
  const openBs = openYear && calendar === 'bikram_sambat' ? bsYearOf(openYear) : null
  // A running year's week can change from a date once the server says it takes one.
  const startable = data.config?.schoolDaysFromMaxDaysAhead
  const lock = openYear && !startable ? { year: yearName(openYear, calendar, language), next: openBs ? localDigits(String(openBs + 1), language) : null } : null
  const bsYear = calendar === 'bikram_sambat' ? bsYearOf(year) : null
  const shownName = yearName(year, calendar, language)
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
  const editingEvent = writable && search.select?.startsWith('event:') ? search.select.slice(6) : null
  const editedEvent = editingEvent && editingEvent !== 'new' ? (data.events.find((e) => e.holidayId === editingEvent) ?? null) : null
  // Nepal's public holidays come from the seed list for the year's BS year (PABSON unless the workspace says otherwise).
  const seedYear = bsYear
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
    title: t('year.yearTitle', { year: shownName }),
    months: data.months,
    terms: data.terms,
    holidays: data.holidays,
    events: data.events,
    holidaysRead: data.holidaysRead,
    ledger: data.ledger,
    ledgerFailed: data.ledgerFailed,
    today,
    calendar,
    language,
    search,
    setSearch,
    week: {
      days: weekDays,
      text: weekText(weekDays, language, t),
      lock,
      canChange: isAdmin && weekRead && !lock,
      coming: data.config?.schoolDaysChange
        ? t('year.days.coming', {
            date: formatSchoolDate(data.config.schoolDaysChange.from, 'long', { calendar, language }),
            week: openDaysText(data.config.schoolDaysChange.schoolDays, language, t),
          })
        : null,
    },
    onChangeWeek: () => setChangingWeek(true),
    write: writable
      ? {
          editTerm: (id) => setSearch({ select: `term:${id}` }),
          editHoliday: (id) => setSearch({ select: `holiday:${id}` }),
          editEvent: (id) => setSearch({ select: `event:${id}` }),
          addPublicHolidays: seedYear && data.holidaysRead ? () => setAddingPublic(true) : null,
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
    closeYear: closable
      ? () =>
          void confirm({
            tier: 3,
            icon: Archive,
            title: t('year.closeConfirm.title', { year: shownName }),
            body: t('year.closeConfirm.body', { year: shownName }),
            confirmLabel: t('year.closeConfirm.confirm', { year: shownName }),
            confirmText: bsYear ? String(bsYear) : (year.name || shownName),
          }).then((ok) => ok && setClosingYear(true))
      : null,
    editYear: writable ? () => setEditingYear(true) : null,
    days,
    bsYear,
    hasCurrentYear: data.years.some((y) => y.isCurrent),
    nextPlanning: planning ? { name: yearName(planning, calendar, language), show: () => setSearch({ year: planning.id, select: undefined }) } : null,
  }
  const yearOption = (y: (typeof data.years)[number]) => ({ id: y.id, name: yearName(y, calendar, language), status: y.status ?? '', startDate: y.startDate, endDate: y.endDate })
  return (
    <>
      {phone ? <PhoneYear {...props} /> : <DeskYear {...props} />}
      {sheet}
      {editingYear && writable && (
        <EditYearPanel
          schoolId={schoolId}
          year={year}
          title={t('year.edit.title', { year: shownName })}
          calendar={calendar}
          language={language}
          today={today}
          onClose={() => setEditingYear(false)}
        />
      )}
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
      {editingEvent && (editingEvent === 'new' || editedEvent) && (
        <HolidayPanel
          mode="event"
          schoolId={schoolId}
          year={year}
          holiday={editedEvent}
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
      {props.week.canChange && openYear && startable ? (
        <SchoolDaysSheet
          schoolId={schoolId}
          schoolName={activeSchool?.name}
          days={weekDays}
          coming={data.config?.schoolDaysChange}
          maxDaysAhead={startable}
          today={today}
          ledger={year.id === openYear.id ? data.ledger : undefined}
          terms={year.id === openYear.id ? data.terms : []}
          yearName={yearName(openYear, calendar, language)}
          calendar={calendar}
          language={language}
          open={changingWeek}
          onClose={() => setChangingWeek(false)}
        />
      ) : props.week.canChange && (
        <SchoolWeekSheet
          schoolId={schoolId}
          days={weekDays}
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
