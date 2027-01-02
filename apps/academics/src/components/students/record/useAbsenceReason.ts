/** "Add a reason" on the record is the homeroom teacher's: who that is, and the save on the day's register. */
import { useContext } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { isRefusal } from '@edforge/api-client/errors'
import { sectionKeys } from '../../../hooks/useSections'
import { getSection } from '../../../services/academics.service'
import { staffKeys } from '../../../hooks/useStaff'
import { useRecordSectionAttendance } from '../../../hooks/useSectionAttendance'
import { getOwnStaffId } from '../../../services/staff.service'
import { teachesHere } from '../../../lib/school/classrooms'
import type { TermDay } from '../../../lib/school/record'

export function useAbsenceReason({ studentId, schoolId, classroomIds, enabled }: { studentId: string; schoolId: string; classroomIds: readonly string[]; enabled: boolean }) {
  const userId = useContext(ABACContext)?.user?.id
  const own = useQuery({
    queryKey: staffKeys.own(userId ?? ''),
    queryFn: () => getOwnStaffId(userId!),
    enabled: enabled && !!userId,
    staleTime: Infinity,
    retry: false,
  })
  const sections = useQueries({
    queries: classroomIds.map((id) => ({
      queryKey: sectionKeys.detail(id),
      queryFn: () => getSection(id, schoolId),
      enabled: enabled && !!schoolId,
      staleTime: 5 * 60 * 1000,
    })),
  })
  // The first open one of these the reader teaches: the register the reason goes on. The server takes no write on a closed class.
  const mine = sections.findIndex((s) => !!s.data && s.data.isActive !== false && s.data.status !== 'closed' && !!own.data && teachesHere({ teacherId: s.data.primaryTeacherId, coTeacherIds: s.data.coTeacherIds ?? [] }, own.data))
  const save = useRecordSectionAttendance()
  const homeroom = mine >= 0
  return {
    homeroom,
    /** Who the homeroom teacher is could not be read, so the job cannot be offered or ruled out. */
    failed: enabled && !homeroom && [own.error, ...sections.map((s) => s.error)].some((e) => !!e && !isRefusal(e)),
    saving: save.isPending,
    save: (day: TermDay, reason: string, onSaved: () => void) =>
      save.mutate(
        // The mark stays as the register took it; only why is added.
        { studentId, schoolId, sectionId: day.sectionId ?? classroomIds[mine]!, date: day.date, status: day.status, excuseReason: reason },
        { onSuccess: onSaved },
      ),
  }
}
