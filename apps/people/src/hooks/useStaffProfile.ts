/**
 * The reads the Staff profile draws from. The record for everyone (the
 * server gives a colleague the directory projection, #2375); the classes they
 * teach or look after and the bus they drive for everyone; leave, papers, the
 * school's card details and today's check-in only for those who see the
 * confidential rows, so a colleague's page asks for nothing it may not show.
 */
import { useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { RecordDocumentResponseDto, SchoolResponseDto, StaffAttendanceEntryDto, TransportRouteResponseDto, TransportVehicleResponseDto } from '@aibrains/shared-types'
import { ABACContext, useIsSchoolLead, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { useClassTeachers, useSchoolDocuments } from '@edforge/api-client/hooks'
import { schoolProfileKey, SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { apiGet } from '../lib/api'
import { classesWentTo, isDirectory, isLeft, type ProfileStaff, type ProfileViewer, type SectionLite } from '../lib/people'
import { useStaffCredentials, useStaffDetail, useStaffLeaveRequests } from './useStaff'
import { useSchoolRoster, useStaffAttendance, useTeacherClassesScope } from './usePeopleData'
import { useCurrentAcademicYear } from './useAcademicYear'

export type SchoolCard = Pick<SchoolResponseDto, 'name' | 'principalName' | 'phone' | 'address' | 'branding' | 'logoUrl'>

const NO_DOCUMENTS: RecordDocumentResponseDto[] = []

/** Every class the person is on, every page. */
function useTaughtSections(staffId: string | undefined, schoolId: string | null) {
  const scope = useTeacherClassesScope(schoolId)
  return useQuery<SectionLite[]>({
    queryKey: ['sections', 'teacher', staffId, 'profile', scope?.schoolId],
    enabled: !!staffId && !!scope,
    staleTime: 60_000,
    queryFn: async () => {
      const items: SectionLite[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: SectionLite[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/academics/sections', { teacherId: staffId, ...scope, limit: 200, ...(cursor && { cursor }) })
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      return items
    },
  })
}

/** Every classroom of the school year, with who taught each and when. */
function useYearSections(schoolId: string | null, academicYearId: string | undefined, enabled: boolean) {
  return useQuery<SectionLite[]>({
    queryKey: ['sections', 'year', schoolId, academicYearId, 'staff-history'],
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const items: SectionLite[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: SectionLite[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/academics/sections', { schoolId, academicYearId, limit: 200, ...(cursor && { cursor }) })
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      // A part of the year's classes can't say where all of someone's went.
      if (cursor) throw new Error('too many classes to read')
      return items
    },
  })
}

/** The buses a driver drives, as the school names the vehicle ("Bus 2"), else the route. A school without buses answers none, or refuses: either way no Bus row. */
function useDrivenBuses(staffId: string | undefined, schoolId: string | null, enabled: boolean) {
  return useQuery<{ id: string; name: string }[]>({
    queryKey: ['transport', 'driven', schoolId, staffId],
    enabled: enabled && !!staffId && !!schoolId,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const q = `schoolId=${encodeURIComponent(schoolId!)}`
      const [routes, vehicles] = await Promise.all([
        apiGet<{ items?: TransportRouteResponseDto[] }>(`/academics/transport/routes?${q}`),
        apiGet<{ items?: TransportVehicleResponseDto[] }>(`/academics/transport/vehicles?${q}`),
      ])
      return (routes.items ?? [])
        .filter((r) => r.driverStaffId === staffId && r.isActive !== false)
        .map((r) => ({ id: r.routeId, name: vehicles.items?.find((v) => v.vehicleId === r.vehicleId)?.label ?? r.name }))
    },
  })
}

export function useStaffProfile(staffId: string, schoolId: string | null, today: string, reads: { papers?: boolean } = {}) {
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

  const sections = useTaughtSections(staff ? staffId : undefined, schoolId)
  const buses = useDrivenBuses(staffId, schoolId, !!staff && staff.role !== 'teacher')
  const leave = useStaffLeaveRequests(full ? staffId : undefined)
  const credentials = useStaffCredentials(full ? staffId : undefined)
  // The school's copies of their papers; off where the school does not keep them.
  const documents = useSchoolDocuments(schoolId, { staffId, canRead: full })
  const homeroom = useClassTeachers(schoolId, { staffId }, { canRead: !!staff })
  const attendance = useStaffAttendance(schoolId, today, today, full)
  const year = useCurrentAcademicYear(school)
  const card = useQuery<SchoolCard>({
    queryKey: [...schoolProfileKey(schoolId), 'staff-card'],
    enabled: full && !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    queryFn: () => apiGet<SchoolCard>(`/schools/${schoolId}`),
  })

  // Only the school's leaders read every class and the staff list, which saying where someone's classes went takes.
  const gone = lead && !!staff && isLeft(staff)
  const yearSections = useYearSections(schoolId, year.data?.yearId, gone)
  const roster = useSchoolRoster(gone || (lead && reads.papers) ? schoolId : null)
  const people = roster.data?.items
  const nameOfUser = (userId: string) => {
    const person = people?.find((m) => m.userId === userId)
    return person && [person.firstName, person.lastSurname].filter(Boolean).join(' ')
  }

  const handed = gone && yearSections.data ? classesWentTo(yearSections.data, staffId) : undefined
  const takers = handed?.staffIds.map((id) => {
    const person = people?.find((m) => m.staffId === id)
    return person && [person.firstName, person.lastSurname].filter(Boolean).join(' ')
  })

  const checkIn: StaffAttendanceEntryDto | undefined = attendance.data?.days
    ?.find((d) => d.date === today)
    ?.entries.find((e) => e.staffId === staffId && (e.status === 'present' || e.status === 'late'))

  return {
    detail,
    staff,
    viewer,
    sections: sections.data ?? [],
    buses: buses.data ?? [],
    leave: leave.data,
    leaveFailed: leave.isError,
    retryLeave: () => void leave.refetch(),
    credentials: credentials.data ?? [],
    documents: documents.data?.items ?? NO_DOCUMENTS,
    /** The school keeps staff papers in EdForge, or that is not known yet. A leader who is refused is told so on the page itself. */
    papersKept: documents.state !== 'off' && (lead || documents.state !== 'refused'),
    /** Nothing is known to be on file only once the read came back; a failed one is not "no papers". */
    papersRead: documents.state,
    lead,
    /** Who added a paper, by their sign-in; only the school's leaders read the staff list. */
    nameOfUser,
    /** Asks for those names again, when they didn't come. */
    retryNames: roster.isError ? () => void roster.refetch() : undefined,
    homeroom: homeroom.data?.items.find((i) => i.staffId === staffId)?.sections ?? [],
    checkIn,
    /** Who took their classes, once they have left and every name is read. */
    wentTo: handed && takers?.every((name): name is string => !!name) ? { names: takers, date: handed.date } : undefined,
    yearStart: year.data?.startDate,
    school: card.data,
  }
}
