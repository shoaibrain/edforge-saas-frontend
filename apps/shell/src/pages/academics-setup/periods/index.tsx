/**
 * Periods and bells (`/academics/setup/periods`, PD-01/PD-02, plan §3.3): the
 * header school's period sets, read only. Desktop is N5 (DesktopPeriods),
 * phones a grouped list per set (PhonePeriods). Shown to people who can change
 * the school's schedule (`scheduling:edit`). While `calendarHomes` is off the
 * route keeps today's home, the old planner's school day step.
 */
import { useMemo, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { useCalendarFlag, usePermission } from '@edforge/abac'
import { Button, InlineAlert, MobilePageFrame } from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
import { useClassPeriods } from '@/hooks/useClassPeriods'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { allowLegacyPlanner } from '../year/search'
import type { PeriodsSearch } from './search'
import { buildPeriodSets, possibleOverlaps, schoolHours, type SourcePeriod, type SourceSchedule } from './sets'
import { usePeriodText, type PeriodsProps } from './view'
import { DesktopPeriods } from './DesktopPeriods'
import { PhonePeriods } from './PhonePeriods'

export default function PeriodsAndBellsPage() {
  const homes = useCalendarFlag('calendarHomes')
  if (!homes) return <Navigate to="/settings/school/year" search={{ step: 'day' }} replace />
  return <Gate />
}

function usePhone() {
  const layout = useShellLayout()
  return layout === 'phone-portrait' || layout === 'phone-landscape'
}

function Frame({ phone, children }: { phone: boolean; children: ReactNode }) {
  const { t } = usePeriodText()
  return phone ? (
    <MobilePageFrame chrome="pushed" title={t('periods.title')} back={{ label: t('periods.back'), href: '/academics' }}>
      {children}
    </MobilePageFrame>
  ) : (
    <SettingsFrame title={t('periods.title')} width="narrow">
      {children}
    </SettingsFrame>
  )
}

function Gate() {
  const { t } = usePeriodText()
  const phone = usePhone()
  const { activeSchoolId } = useActiveSchool()
  const canEdit = usePermission('edit', 'scheduling', activeSchoolId ?? undefined)
  const message = !activeSchoolId ? t('periods.noSchool') : !canEdit ? t('periods.noAccess') : null
  if (message) {
    return (
      <Frame phone={phone}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </Frame>
    )
  }
  return <SchoolPeriods key={activeSchoolId} schoolId={activeSchoolId!} phone={phone} />
}

const listOf = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[]
  const box = data as { items?: T[]; data?: T[] } | undefined
  return box?.items ?? box?.data ?? []
}

function SchoolPeriods({ schoolId, phone }: { schoolId: string; phone: boolean }) {
  const { t } = usePeriodText()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as PeriodsSearch
  const canOpenSettings = usePermission('view', 'settings:school', schoolId)
  const periodsQuery = useClassPeriods(schoolId)
  const bellsQuery = useBellSchedules(schoolId)

  const sets = useMemo(() => {
    const periods = listOf<{ periodId: string; classPeriodName: string } & Omit<SourcePeriod, 'id' | 'name'>>(periodsQuery.data).map((p) => ({ ...p, id: p.periodId, name: p.classPeriodName }))
    return buildPeriodSets(periods, listOf<SourceSchedule>(bellsQuery.data))
  }, [periodsQuery.data, bellsQuery.data])

  const loading = periodsQuery.isLoading || bellsQuery.isLoading
  const partial = !!periodsQuery.error || !!bellsQuery.error
  if (loading) {
    return phone ? (
      <MobilePageFrame chrome="pushed" title={t('periods.title')} back={{ label: t('periods.back'), href: '/academics' }} state="loading">
        {null}
      </MobilePageFrame>
    ) : (
      <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />
    )
  }

  const openOldPlanner = canOpenSettings
    ? () => {
        allowLegacyPlanner()
        void navigate({ to: '/settings/school/year', search: { step: 'day' } })
      }
    : null

  if (sets.length === 0) {
    return (
      <Frame phone={phone}>
        <InlineAlert variant={partial ? 'warning' : 'info'}>{partial ? t('periods.loadFailed') : t('periods.empty')}</InlineAlert>
        {openOldPlanner && (
          <Button variant="outline" className="mt-4 min-h-11" onClick={openOldPlanner}>
            {t('periods.oldPlanner')}
          </Button>
        )}
      </Frame>
    )
  }

  const props: PeriodsProps = {
    sets,
    hours: schoolHours(sets),
    overlaps: possibleOverlaps(sets),
    selected: sets.find((s) => s.key === search.set) ?? sets[0],
    select: (key) => void navigate({ to: '/academics/setup/periods', search: { set: key }, replace: true } as never),
    openOldPlanner,
    partial,
  }
  return phone ? <PhonePeriods {...props} /> : <DesktopPeriods {...props} />
}
