/**
 * The design's Timetable place (/academics/timetable): the whole school, scoped by
 * the server to what each role reads, and the Cover a class sheet at
 * `?view=cover&section=<sectionId>&period=<classPeriodId>`. The sheet is off with
 * its entry points until the server's side of it is switched on, and its address
 * then shows the timetable.
 */
import { useAcadFlag } from '@edforge/abac'
import { NoAccess } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { v2Role } from '../../../config/nav-v2'
import { CoverTask } from './cover/CoverTask'
import { coverParams } from './cover/href'
import { roles } from './roles'
import { WholeSchool } from './school/WholeSchool'

export default function TimetablePage() {
  const findCover = useAcadFlag('acadTodayFindCover')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const cover = coverParams(window.location.search)
  if (findCover && cover && schoolId) return <CoverTask key={`${cover.sectionId}~${cover.classPeriodId}`} schoolId={schoolId} sectionId={cover.sectionId} classPeriodId={cover.classPeriodId} />
  return <SchoolTimetable />
}

function SchoolTimetable() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  useFramePage()
  if (!schoolId || !role) return null
  if (!roles.includes(role)) return <NoAccess title="The timetable is for staff" who="Families see their child’s day on Today." />
  return <WholeSchool schoolId={schoolId} teacher={role === 'teacher'} leader={role !== 'teacher'} />
}
