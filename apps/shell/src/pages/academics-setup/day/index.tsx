/**
 * School day (`/academics/setup/day`, SET-B5): today's shifts on one time
 * axis from the shift profile, the shift cards and the special days from the
 * bell list. `?shift=<id>` opens the shift form (`new` adds one, SET-B6).
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { InlineAlert } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import type { SetupStepState } from '@/components/scheduling/setup-steps'
import { DateRangeBellSheet } from '@/components/scheduling/DateRangeBellSheet'
import { clockIn, columnsFromBells, fallbackNeeded, missingKinds, span, type DayKind } from './day'
import { useDayData, type DayData } from './useDayData'
import { DeskDay } from './DeskDay'
import { PhoneDay } from './PhoneDay'
import { ShiftForm } from './ShiftForm'
import { NEW_SHIFT, type DaySearch } from './search'
import { DAY_ROUTE, useDayText } from './parts'

function useBack() {
  const { t } = useTranslation('nav')
  return useSetupBack(t('module.academics'), '/academics/setup')
}

function useClock(timeZone: string | null | undefined) {
  const [now, setNow] = useState(() => clockIn(timeZone))
  useEffect(() => {
    setNow(clockIn(timeZone))
    const id = window.setInterval(() => setNow(clockIn(timeZone)), 30 * 1000)
    return () => window.clearInterval(id)
  }, [timeZone])
  return now
}

export default function SchoolDayPage() {
  const { k } = useDayText()
  const back = useBack()
  const { activeSchoolId } = useActiveSchool()
  const access = useSchedulingAccess(activeSchoolId)
  const search = useSearch({ strict: false }) as DaySearch
  const message = !activeSchoolId ? k('noSchool') : !(access.canViewScheduling || access.canEditCalendar) ? k('noAccess') : null
  if (message) {
    return (
      <SettingsFrame title={k('title')} width="narrow" back={back}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </SettingsFrame>
    )
  }
  return (
    <SchoolDay
      key={activeSchoolId}
      schoolId={activeSchoolId!}
      shift={search.shift}
      from={search.from}
      canCreate={access.canCreateBell}
      canEdit={access.canEditBell}
      canDelete={access.canDeleteBell}
      canEditCalendar={access.canEditCalendar}
    />
  )
}

/** No bell: not started. A default bell: ready. Bells but no default: to check. */
function stepStateOf(data: DayData): SetupStepState | undefined {
  if (data.isLoading || data.isError) return undefined
  if (data.cards.length === 0) return 'todo'
  if (data.cards.some((c) => c.isDefault)) return 'done'
  // Shifts alone are enough when together they cover every grade the school teaches.
  const graded = data.cards.filter((c) => c.graded).map((c) => ({ gradeLevels: c.bell.gradeLevels ?? [] }))
  return graded.length > 0 && !fallbackNeeded(graded, data.enabled) ? 'done' : 'check'
}

export function SchoolDay({
  schoolId,
  shift,
  from,
  canCreate,
  canEdit,
  canDelete,
  canEditCalendar,
}: {
  schoolId: string
  shift?: string
  from?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canEditCalendar: boolean
}) {
  const { k, time } = useDayText()
  const navigate = useNavigate()
  const back = useBack()
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const now = useClock(useSettings().timezone)
  const data = useDayData(schoolId)
  const [chosen, setChosen] = useState<DayKind | null>(null)
  /** The bell the dates sheet opens on: an id, `null` for Clear, undefined when shut. */
  const [datesBell, setDatesBell] = useState<string | null>()
  const datesSheet = (
    <DateRangeBellSheet
      open={datesBell !== undefined}
      onClose={() => setDatesBell(undefined)}
      schoolId={schoolId}
      allowed={canEditCalendar}
      bellScheduleId={datesBell}
    />
  )
  const kind = chosen ?? data.todayKind
  const today = kind === data.todayKind && data.columns.length > 0
  const columns = useMemo(() => (today ? data.columns : columnsFromBells(data.bells, kind, data.today, data.enabled)), [today, data.columns, data.bells, kind, data.today, data.enabled])
  const missing = useMemo(() => missingKinds(data.bells, data.today, data.todayKind, data.columns.length > 0), [data.bells, data.today, data.todayKind, data.columns.length])
  const state = data.isLoading ? 'loading' : data.isError ? 'error' : 'ready'
  const whole = span(columns)
  const caption = whole ? k('hours', { from: time(whole.start), to: time(whole.end) }) : ''

  if (shift && state === 'ready' && (shift === NEW_SHIFT ? canCreate : canEdit)) {
    const backToDay = { label: k('form.back'), href: DAY_ROUTE, onPress: () => void navigate({ to: DAY_ROUTE, search: {} } as never) }
    return (
      <>
        <ShiftForm data={data} schoolId={schoolId} shift={shift} from={from} back={backToDay} phone={phone} canCreate={canCreate} canDelete={canDelete} onClearDates={() => setDatesBell(null)} />
        {datesSheet}
      </>
    )
  }

  const view = {
    data,
    state,
    caption,
    kind,
    onKind: setChosen,
    missing,
    columns,
    preview: !today,
    now: today ? now : undefined,
    schoolId,
    canCreate,
    canEdit,
    canDelete,
    stepState: stepStateOf(data),
    onAdd: () => void navigate({ to: DAY_ROUTE, search: { shift: NEW_SHIFT } } as never),
    canEditCalendar,
    onUseOnDates: setDatesBell,
  } as const
  return (
    <>
      {phone ? <PhoneDay {...view} back={back} /> : <DeskDay {...view} />}
      {datesSheet}
    </>
  )
}
