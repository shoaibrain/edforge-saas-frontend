/**
 * School year (`/academics/setup/year`, SY-01, plan §3.2): the header's
 * school's year, read-only for now. Desktop is the N4 planner (DesktopPlanner),
 * phones the G5 months by term (PhonePlanner). Shown to people who can change
 * the school's schedule (`scheduling:edit`). While `calendarHomes` is off the
 * route keeps today's home, the old planner in Settings.
 */
import { useState } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCalendarFlag, usePermission } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { InlineAlert, MobilePageFrame } from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { useShellLayout } from '@/hooks/useShellLayout'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { usePlannerData } from './usePlannerData'
import { allowLegacyPlanner, type YearSearch } from './search'
import { SchoolWeekSheet } from './SchoolWeek'
import { DesktopPlanner } from './DesktopPlanner'
import { PhonePlanner } from './PhonePlanner'
import { weekText, yearName, type PlannerProps } from './view'
import type { PlanCalendar } from './plan'

export default function SchoolYearPlannerPage() {
  const homes = useCalendarFlag('calendarHomes')
  const search = useSearch({ strict: false }) as YearSearch
  if (!homes) return <Navigate to="/settings/school/year" search={{ step: search.panel }} replace />
  return <Planner search={search} />
}

function Planner({ search }: { search: YearSearch }) {
  const { t, i18n } = useTranslation('calendar')
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const { activeSchoolId } = useActiveSchool()
  const canEdit = usePermission('edit', 'scheduling', activeSchoolId ?? undefined)
  const title = t('year.title')

  const message = !activeSchoolId ? t('year.noSchool') : !canEdit ? t('year.noAccess') : null
  if (message) {
    return phone ? (
      <MobilePageFrame chrome="pushed" title={title} back={{ label: t('year.back'), href: '/academics' }}>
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
  const canOpenSettings = usePermission('view', 'settings:school', schoolId)
  const data = usePlannerData(schoolId, calendar, search.year)
  const [changingWeek, setChangingWeek] = useState(false)
  const title = t('year.title')
  const back = { label: t('year.back'), href: '/academics' }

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
      </SettingsFrame>
    )
  }

  const year = data.year
  const openYear = data.years.find((y) => y.status === 'active')
  const days = data.config?.schoolDays?.length ? [...data.config.schoolDays] : (data.ledger?.schoolWeek ?? [])
  const locked = openYear ? t('year.week.locked', { year: yearName(openYear, calendar, language) }) : null
  const setSearch = (next: Partial<YearSearch>) =>
    void navigate({ to: '/academics/setup/year', search: (prev: YearSearch) => ({ ...prev, ...next }), replace: true } as never)

  const props: PlannerProps = {
    schoolId,
    years: data.years,
    year,
    title: t('year.yearTitle', { year: yearName(year, calendar, language) }),
    months: data.months,
    terms: data.terms,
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
    openOldPlanner: canOpenSettings
      ? () => {
          allowLegacyPlanner()
          void navigate({ to: '/settings/school/year', search: { step: search.panel ?? 'dates' } })
        }
      : null,
  }
  return (
    <>
      {phone ? <PhonePlanner {...props} /> : <DesktopPlanner {...props} />}
      {props.week.canChange && <SchoolWeekSheet schoolId={schoolId} days={days} open={changingWeek} onClose={() => setChangingWeek(false)} />}
    </>
  )
}
