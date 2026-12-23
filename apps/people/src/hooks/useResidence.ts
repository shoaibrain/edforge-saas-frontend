/**
 * Residence reads for the care pages (contract at edforge 43002774d, batch 3):
 * residences, a residence's beds, stays, weekend passes, night attendance and
 * its alerts. Each read waits for its feature switch, so a school without the
 * residence turned on makes no call.
 */
import { useQuery } from '@tanstack/react-query'
import type {
  ResidenceOccupancyResponseDto,
  ResidenceResponseDto,
  ResidencyResponseDto,
  ResidentialLeaveResponseDto,
  RollCallAlertsResponseDto,
  RollCallSheetResponseDto,
} from '@aibrains/shared-types'
import { useFeature } from '@edforge/api-client/features'
import { apiGet } from '../lib/api'

export type RollCallSession = 'morning' | 'evening' | 'night'

const residenceKeys = {
  all: ['people', 'residence'] as const,
  residences: (schoolId: string) => [...residenceKeys.all, 'residences', schoolId] as const,
  occupancy: (schoolId: string, residenceId: string) => [...residenceKeys.all, 'occupancy', schoolId, residenceId] as const,
  stays: (schoolId: string, residenceId: string) => [...residenceKeys.all, 'stays', schoolId, residenceId] as const,
  passes: (schoolId: string) => [...residenceKeys.all, 'passes', schoolId] as const,
  roll: (schoolId: string, residenceId: string, date: string, session: RollCallSession) =>
    [...residenceKeys.all, 'roll', schoolId, residenceId, date, session] as const,
  alerts: (schoolId: string) => [...residenceKeys.all, 'roll-alerts', schoolId] as const,
}

const base = (schoolId: string) => `/academics/schools/${schoolId}`

/** The school's residences. For a warden, the server returns only their own. */
export function useResidences(schoolId: string | null | undefined) {
  const on = useFeature('acadResidential')
  return useQuery<ResidenceResponseDto[]>({
    queryKey: residenceKeys.residences(schoolId ?? ''),
    enabled: on && !!schoolId,
    staleTime: 60_000,
    queryFn: () => apiGet<ResidenceResponseDto[]>(`${base(schoolId!)}/residences`),
  })
}

/** Every room and bed of one residence, with who is in each bed. */
export function useOccupancy(schoolId: string | null | undefined, residenceId: string | null | undefined) {
  const on = useFeature('acadResidential')
  return useQuery<ResidenceOccupancyResponseDto>({
    queryKey: residenceKeys.occupancy(schoolId ?? '', residenceId ?? ''),
    enabled: on && !!schoolId && !!residenceId,
    staleTime: 30_000,
    queryFn: () => apiGet<ResidenceOccupancyResponseDto>(`${base(schoolId!)}/residences/${residenceId}/occupancy`),
  })
}

/** The live stays in one residence; their end dates draw the "From Jun 12" plan. */
export function useStays(schoolId: string | null | undefined, residenceId: string | null | undefined) {
  const on = useFeature('acadResidential')
  return useQuery<ResidencyResponseDto[]>({
    queryKey: residenceKeys.stays(schoolId ?? '', residenceId ?? ''),
    enabled: on && !!schoolId && !!residenceId,
    staleTime: 30_000,
    queryFn: () => apiGet<ResidencyResponseDto[]>(`${base(schoolId!)}/residencies`, { residenceId, status: 'active' }),
  })
}

/** Weekend passes that are still open: asked, agreed or out. */
export function useWeekendPasses(schoolId: string | null | undefined) {
  const on = useFeature('acadResidential')
  return useQuery<ResidentialLeaveResponseDto[]>({
    queryKey: residenceKeys.passes(schoolId ?? ''),
    enabled: on && !!schoolId,
    staleTime: 30_000,
    queryFn: () => apiGet<ResidentialLeaveResponseDto[]>(`${base(schoolId!)}/residential-leaves`, { status: 'open' }),
  })
}

/** One night's attendance sheet for a residence. */
export function useNightAttendance(
  schoolId: string | null | undefined,
  residenceId: string | null | undefined,
  date: string,
  session: RollCallSession,
) {
  const on = useFeature('acadRollCall')
  return useQuery<RollCallSheetResponseDto>({
    queryKey: residenceKeys.roll(schoolId ?? '', residenceId ?? '', date, session),
    enabled: on && !!schoolId && !!residenceId && !!date,
    staleTime: 15_000,
    queryFn: () => apiGet<RollCallSheetResponseDto>(`${base(schoolId!)}/residences/${residenceId}/roll-calls/${date}/${session}`),
  })
}

/** Girls marked missing at night attendance, for the residence head. */
export function useNightAlerts(schoolId: string | null | undefined) {
  const on = useFeature('acadRollCallAlerts')
  return useQuery<RollCallAlertsResponseDto>({
    queryKey: residenceKeys.alerts(schoolId ?? ''),
    enabled: on && !!schoolId,
    staleTime: 30_000,
    queryFn: () => apiGet<RollCallAlertsResponseDto>(`${base(schoolId!)}/residential-roll-call-alerts`),
  })
}
