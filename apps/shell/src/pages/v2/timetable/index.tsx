/**
 * Timetable (design place `timetable`, route /academics/timetable). Only its
 * Cover a class sheet is built: `?view=cover&section=<sectionId>&period=<classPeriodId>`.
 * The whole-school timetable isn't built yet, so without the sheet the route
 * shows what it showed before: nothing. The sheet is off with its entry points
 * until the server's side of it is switched on.
 */
import { useAcadFlag } from '@edforge/abac'
import { NotFound } from '../../../components/layout/NotFound'
import { useAppStore } from '../../../stores/app.store'
import { CoverTask } from './cover/CoverTask'
import { coverParams } from './cover/href'

export default function TimetablePage() {
  const findCover = useAcadFlag('acadTodayFindCover')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const cover = coverParams(window.location.search)
  if (!findCover || !cover || !schoolId) return <NotFound />
  return <CoverTask key={`${cover.sectionId}~${cover.classPeriodId}`} schoolId={schoolId} sectionId={cover.sectionId} classPeriodId={cover.classPeriodId} />
}
