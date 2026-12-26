/** "Add a reason" on the record is the homeroom teacher's: who that is, and the save on the day's register. */
import { useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { isRefusal } from '@edforge/api-client/errors'
import { useSection } from '../../../hooks/useSections'
import { staffKeys } from '../../../hooks/useStaff'
import { useRecordSectionAttendance } from '../../../hooks/useSectionAttendance'
import { getOwnStaffId } from '../../../services/staff.service'
import { teachesHere } from '../../../lib/school/classrooms'
import type { TermDay } from '../../../lib/school/record'

export function useAbsenceReason({ studentId, schoolId, classroomId, enabled }: { studentId: string; schoolId: string; classroomId?: string; enabled: boolean }) {
  const userId = useContext(ABACContext)?.user?.id
  const own = useQuery({
    queryKey: staffKeys.own(userId ?? ''),
    queryFn: () => getOwnStaffId(userId!),
    enabled: enabled && !!userId,
    staleTime: Infinity,
    retry: false,
  })
  const section = useSection({ sectionId: classroomId ?? '', schoolId, enabled: enabled && !!classroomId })
  const home = section.data
  const save = useRecordSectionAttendance()
  const homeroom = !!home && !!own.data && teachesHere({ teacherId: home.primaryTeacherId, coTeacherIds: home.coTeacherIds ?? [] }, own.data)
  return {
    homeroom,
    /** Who the homeroom teacher is could not be read, so the job cannot be offered or ruled out. */
    failed: enabled && [own.error, section.error].some((e) => !!e && !isRefusal(e)),
    saving: save.isPending,
    save: (day: TermDay, reason: string, onSaved: () => void) =>
      save.mutate(
        // The mark stays as the register took it; only why is added.
        { studentId, schoolId, sectionId: day.sectionId ?? classroomId!, date: day.date, status: day.status, excuseReason: reason },
        { onSuccess: onSaved },
      ),
  }
}
