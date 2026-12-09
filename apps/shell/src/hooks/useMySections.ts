/**
 * The classrooms the signed-in user teaches at the active school today, for
 * Today's teach job (Round 4 C-01). Asked only of someone who holds Teacher
 * there, so a leader or an accountant pays no request for it. One read: the
 * dated timetable (#1628 R4B-11), which also carries the day's bell times and
 * cover.
 */
import { useQuery } from '@tanstack/react-query'
import type { SectionTimetableResponseDto } from '@aibrains/shared-types'
import { useAuthStore } from '../stores/auth.store'
import { getMyTimetable, type TeacherSectionItem } from '../services/home.service'
import { mayTeach } from '../lib/today-jobs'
import { weekdayOf } from '../lib/teacher-day'

export type MySections =
  /** Not a teacher here, or the read failed: the teach job is left out. */
  | { state: 'unknown'; sections: []; timetable?: undefined }
  | { state: 'loading'; sections: []; timetable?: undefined }
  | { state: 'ready'; sections: TeacherSectionItem[]; timetable: SectionTimetableResponseDto }

export const mySectionsKeys = {
  timetable: (schoolId: string) => ['home', 'my-timetable', schoolId] as const,
}

/** Today's classrooms from the timetable, once each, meeting in the periods it lists. */
export function timetableSections(tt: SectionTimetableResponseDto): TeacherSectionItem[] {
  const weekday = weekdayOf(tt.date)
  const out = new Map<string, TeacherSectionItem>()
  for (const p of tt.periods) {
    const meeting = { dayOfWeek: weekday, classPeriodId: p.classPeriodId }
    const seen = out.get(p.sectionId)
    if (seen) {
      seen.meetings!.push(meeting)
      continue
    }
    out.set(p.sectionId, {
      sectionId: p.sectionId,
      sectionNumber: '',
      sectionName: p.sectionName,
      courseName: p.courseName,
      courseCode: null,
      currentEnrollment: 0,
      maxEnrollment: 0,
      locationRoomNumber: p.room,
      isActive: true,
      meetings: [meeting],
    })
  }
  return [...out.values()]
}

export function useMySections(schoolId: string | null, { enabled = true }: { enabled?: boolean } = {}): MySections {
  const user = useAuthStore((s) => s.user)
  const asks = enabled && !!user && !!schoolId && mayTeach(user, schoolId)
  const read = useQuery({
    queryKey: mySectionsKeys.timetable(schoolId ?? ''),
    queryFn: () => getMyTimetable(schoolId!),
    enabled: asks,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  if (!asks || read.isError) return { state: 'unknown', sections: [] }
  if (!read.isSuccess) return { state: 'loading', sections: [] }
  return { state: 'ready', sections: timetableSections(read.data), timetable: read.data }
}
