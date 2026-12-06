/**
 * Periods and bells (`/academics/setup/periods`, PD-01/PD-02, plan §3.3, P-8
 * board 7): the header school's period sets. Desktop is N5 (DesktopPeriods),
 * phones a grouped list per set (PhonePeriods). Bell sets are added (from a
 * preset or blank), renamed, made the default and deleted in BellSetPanel;
 * a period of any set is added, edited and deleted in PeriodPanel (board 8).
 * Shown to people who can change the school's schedule (`scheduling:edit`). Opened from the phone account
 * sheet, its back reads "‹ Account" and returns there (#760).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { usePermission } from '@edforge/abac'
import { Button, InlineAlert, MobilePageFrame } from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
import { useClassPeriods } from '@/hooks/useClassPeriods'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import type { BellScheduleResponseDto, ClassPeriodResponseDto } from '@aibrains/shared-types'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { allowLegacyPlanner } from '../year/search'
import type { PeriodsSearch } from './search'
import { buildPeriodSets, possibleOverlaps, schoolHours, type SourcePeriod, type SourceSchedule } from './sets'
import { usePeriodText, usePeriodsBack, type PeriodsProps } from './view'
import { DesktopPeriods } from './DesktopPeriods'
import { PhonePeriods } from './PhonePeriods'
import { BellSetPanel } from './BellSetPanel'
import { PeriodPanel } from './PeriodPanel'

function usePhone() {
  const layout = useShellLayout()
  return layout === 'phone-portrait' || layout === 'phone-landscape'
}

function Frame({ phone, children }: { phone: boolean; children: ReactNode }) {
  const { t } = usePeriodText()
  const back = usePeriodsBack()
  return phone ? (
    <MobilePageFrame chrome="pushed" title={t('periods.title')} back={back}>
      {children}
    </MobilePageFrame>
  ) : (
    <SettingsFrame title={t('periods.title')} width="narrow">
      {children}
    </SettingsFrame>
  )
}

export default function PeriodsAndBellsPage() {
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
  const back = usePeriodsBack()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as PeriodsSearch
  const canOpenSettings = usePermission('view', 'settings:school', schoolId)
  const periodsQuery = useClassPeriods(schoolId)
  const bellsQuery = useBellSchedules(schoolId)
  /** The bell set panel: a bell schedule's id, '' for a new set, or closed. */
  const [bellPanel, setBellPanel] = useState<string | null>(null)
  /** The period panel: the set and the row (null for a new period), or closed. */
  const [periodPanel, setPeriodPanel] = useState<{ setKey: string; rowId: string | null } | null>(null)

  const schedules = useMemo(() => listOf<BellScheduleResponseDto>(bellsQuery.data), [bellsQuery.data])
  const classPeriods = useMemo(() => listOf<ClassPeriodResponseDto>(periodsQuery.data), [periodsQuery.data])
  const sets = useMemo(() => {
    const periods = classPeriods.map((p) => ({ ...(p as Omit<SourcePeriod, 'id' | 'name'>), id: p.periodId, name: p.classPeriodName }))
    return buildPeriodSets(periods, schedules as unknown as SourceSchedule[])
  }, [classPeriods, schedules])

  const loading = periodsQuery.isLoading || bellsQuery.isLoading
  const partial = !!periodsQuery.error || !!bellsQuery.error
  if (loading) {
    return phone ? (
      <MobilePageFrame chrome="pushed" title={t('periods.title')} back={back} state="loading">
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

  const select = (key: string) => void navigate({ to: '/academics/setup/periods', search: { set: key }, replace: true } as never)
  const openBellSet = (key: string | null) => setBellPanel(key === null ? '' : key.replace(/^bell:/, ''))
  const editing = bellPanel ? schedules.find((s) => s.bellScheduleId === bellPanel) : undefined
  const panel =
    bellPanel === '' || editing ? (
      <BellSetPanel
        key={bellPanel}
        phone={phone}
        schoolId={schoolId}
        schedule={editing ?? null}
        hasDefault={schedules.some((s) => s.isDefault)}
        onClose={() => setBellPanel(null)}
        onCreated={(key) => {
          setBellPanel(null)
          select(key)
        }}
      />
    ) : periodPanel ? (
      <PeriodPanel
        key={`${periodPanel.setKey}|${periodPanel.rowId}`}
        phone={phone}
        schoolId={schoolId}
        sets={sets}
        schedules={schedules}
        classPeriods={classPeriods}
        setKey={periodPanel.setKey}
        rowId={periodPanel.rowId}
        onClose={() => setPeriodPanel(null)}
      />
    ) : null

  if (sets.length === 0) {
    return (
      <Frame phone={phone}>
        <InlineAlert variant={partial ? 'warning' : 'info'}>{partial ? t('periods.loadFailed') : t('periods.empty')}</InlineAlert>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="h-11 min-h-11" onClick={() => openBellSet(null)}>
            {t('periods.addBellSet')}
          </Button>
          {openOldPlanner && (
            <Button variant="outline" className="h-11 min-h-11" onClick={openOldPlanner}>
              {t('periods.oldPlanner')}
            </Button>
          )}
        </div>
        {panel}
      </Frame>
    )
  }

  const props: PeriodsProps = {
    sets,
    hours: schoolHours(sets),
    overlaps: possibleOverlaps(sets),
    selected: sets.find((s) => s.key === search.set) ?? sets[0],
    select,
    openOldPlanner,
    partial,
    openBellSet,
    openPeriod: (setKey, rowId) => setPeriodPanel({ setKey, rowId }),
  }
  return (
    <>
      {phone ? <PhonePeriods {...props} /> : <DesktopPeriods {...props} />}
      {panel}
    </>
  )
}
