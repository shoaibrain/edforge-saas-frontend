/**
 * The reads the Staff profile draws from. The record for everyone (the
 * server gives a colleague the directory projection, #2375); the classes they
 * teach and the bus they drive for everyone; leave, papers and today's
 * check-in only for those who see the confidential rows, so a colleague's
 * page asks for nothing it may not show.
 */
import { useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { StaffAttendanceEntryDto, TransportRouteResponseDto } from '@aibrains/shared-types'
import { ABACContext, useIsSchoolLead, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { schoolProfileKey, SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { apiGet } from '../lib/api'
import { isDirectory, type ProfileStaff, type ProfileViewer, type SectionLite } from '../lib/people'
import { useStaffCredentials, useStaffDetail, useStaffLeaveRequests } from './useStaff'
import { useStaffAttendance } from './usePeopleData'
import { useCurrentAcademicYear } from './useAcademicYear'

/** Every class the person is on, every page. */
function useTaughtSections(staffId: string | undefined) {
  return useQuery<SectionLite[]>({
    queryKey: ['sections', 'teacher', staffId, 'profile'],
    enabled: !!staffId,
    staleTime: 60_000,
    queryFn: async () => {
      const items: SectionLite[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: SectionLite[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/academics/sections', { teacherId: staffId, limit: 200, ...(cursor && { cursor }) })
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      return items
    },
  })
}

/** The routes a driver drives. A school without buses answers none, or refuses: either way no Bus row. */
function useDrivenRoutes(staffId: string | undefined, enabled: boolean) {
  return useQuery<TransportRouteResponseDto[]>({
    queryKey: ['transport', 'routes', 'driver', staffId],
    enabled: enabled && !!staffId,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => (await apiGet<{ items?: TransportRouteResponseDto[] }>('/academics/transport/routes')).items?.filter((r) => r.driverStaffId === staffId && r.isActive !== false) ?? [],
  })
}

export function useStaffProfile(staffId: string, schoolId: string | null, today: string) {
  const me = useContext(ABACContext)?.user?.id
  const school = schoolId ?? undefined
  const lead = useIsSchoolLead(schoolId)
  const admin = useIsTenantAdmin()
  const edit = usePermission('edit', 'staff', school)
  const decide = usePermission('manage', 'staff', school)

  const detail = useStaffDetail(staffId)
  const staff = detail.data as ProfileStaff | undefined
  const self = !!me && !!staff?.userId && staff.userId === me
  // The directory projection is the server saying this reader is a colleague, whatever the client thinks.
  const full = !!staff && (lead || self) && !isDirectory(staff)
  const viewer: ProfileViewer = { self, full, edit, decide, login: admin }

  const sections = useTaughtSections(staff ? staffId : undefined)
  const routes = useDrivenRoutes(staffId, !!staff && staff.role !== 'teacher')
  const leave = useStaffLeaveRequests(full ? staffId : undefined)
  const papers = useStaffCredentials(full ? staffId : undefined)
  const attendance = useStaffAttendance(schoolId, today, today, full)
  const year = useCurrentAcademicYear(school)
  const principal = useQuery<string | null>({
    queryKey: [...schoolProfileKey(schoolId), 'principal'],
    enabled: full && !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    queryFn: async () => (await apiGet<{ principalName?: string }>(`/schools/${schoolId}`)).principalName ?? null,
  })

  const checkIn: StaffAttendanceEntryDto | undefined = attendance.data?.days
    ?.find((d) => d.date === today)
    ?.entries.find((e) => e.staffId === staffId && (e.status === 'present' || e.status === 'late'))

  return {
    detail,
    staff,
    viewer,
    sections: sections.data ?? [],
    routes: routes.data ?? [],
    leave: leave.data,
    leaveFailed: leave.isError,
    retryLeave: () => void leave.refetch(),
    papers: papers.data ?? [],
    checkIn,
    yearStart: year.data?.startDate,
    principalName: principal.data ?? undefined,
  }
}
