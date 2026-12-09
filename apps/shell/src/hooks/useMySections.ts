/**
 * The classrooms the signed-in user teaches at the active school, for Today's
 * teach job (Round 4 C-01). Asked only of someone who holds Teacher there, so a
 * leader or an accountant pays no request for it. Until #1628 R4B-1 ships
 * `sections/mine`, it is two reads: the user's staff record, then the year's
 * classrooms filtered by that staff id.
 */
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../stores/auth.store'
import { getMySections, getOwnStaffId, type TeacherSectionItem } from '../services/home.service'
import { mayTeach } from '../lib/today-jobs'

export type MySections =
  /** Not a teacher here, no staff record, or a read failed: the teach job is left out. */
  | { state: 'unknown'; sections: [] }
  | { state: 'loading'; sections: [] }
  | { state: 'ready'; sections: TeacherSectionItem[] }

export const mySectionsKeys = {
  ownStaff: (userId: string) => ['own-staff-id', userId] as const,
  sections: (schoolId: string, yearId: string, staffId: string) => ['home', 'my-sections', schoolId, yearId, staffId] as const,
}

export function useMySections(schoolId: string | null, academicYearId: string | undefined, { enabled = true }: { enabled?: boolean } = {}): MySections {
  const user = useAuthStore((s) => s.user)
  const asks = enabled && !!user && mayTeach(user, schoolId)
  const own = useQuery({
    queryKey: mySectionsKeys.ownStaff(user?.id ?? ''),
    queryFn: () => getOwnStaffId(user!.id),
    enabled: asks,
    staleTime: Infinity,
    retry: false,
  })
  const staffId = own.data ?? null
  const mine = useQuery({
    queryKey: mySectionsKeys.sections(schoolId ?? '', academicYearId ?? '', staffId ?? ''),
    queryFn: () => getMySections(schoolId!, academicYearId!, staffId!),
    enabled: asks && !!schoolId && !!academicYearId && !!staffId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  if (!asks || own.isError || (own.isSuccess && !staffId) || mine.isError) return { state: 'unknown', sections: [] }
  if (!mine.isSuccess) return { state: 'loading', sections: [] }
  return { state: 'ready', sections: mine.data }
}
