/**
 * A classroom on a phone (#717 spec §5.3, C10).
 *
 * - With a step open (?mode=: take attendance, record marks, finalize, add
 *   students, roll numbers, roster PDF, close), the step owns the screen: no
 *   header, cover, banner or tab strip. The attendance step brings its own
 *   frame; the others sit on the grouped page background.
 * - ?tab=classwork|people|progress pushes that section with "‹ {class}".
 * - Otherwise, held upright, the classroom is its pushed screen
 *   (PushedClassroom, board D7). On its side it stays one grouped screen:
 *   today's attendance, the class, and progress. No cover image (no pictures
 *   on phone screens).
 */
import { useDayStatus } from '../../../hooks/useDayStatus'
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClipboardCheck, FileText, TrendingUp, Users } from 'lucide-react'
import { GroupedList, ListRow, MobilePageFrame, useIsPhonePortrait } from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle } from '../../../lib/classroom-title'
import { useSectionAttendanceRecords } from '../../../hooks/useSectionAttendance'
import { summarizeByBucket } from '../../attendance/attendanceStatus'
import type { AttendanceStatus } from '../../../services/academics.service'
import { classroomToday } from '../../../lib/school/attendance'
import { ClosedClassroomBanner } from '../ClosedClassroomBanner'
import { PushedClassroom } from './PushedClassroom'

export type PhoneClassroomTab = 'classwork' | 'people' | 'progress'

export interface PhoneClassroomProps {
  section: SectionResponseDto
  /** Grade · class teacher (`classroomSubtitle`), as the desktop header has it (L-16). */
  subtitle: string
  schoolId: string
  closed: boolean
  canReopen: boolean
  /** The open step (?mode=), if any. */
  mode?: string
  /** The pushed section (?tab=), if any. */
  tab: PhoneClassroomTab | null
  /** The step or the pushed section, rendered by the page. */
  content: ReactNode
  trailing?: ReactNode
}

export function PhoneClassroom({ section, subtitle, schoolId, closed, canReopen, mode, tab, content, trailing }: PhoneClassroomProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const portrait = useIsPhonePortrait()
  const title = classroomTitle(section)
  const go = (search: Record<string, unknown>) => navigate({ search: search as never })

  if (mode) {
    return mode === 'attendance' ? <>{content}</> : <div className="min-h-full bg-[rgb(var(--background-primary))] px-4 pb-8 pt-3">{content}</div>
  }

  if (tab) {
    return (
      <MobilePageFrame title={t(`classrooms.tabs.${tab}`)} back={{ label: title, onPress: () => go({ tab: undefined }) }}>
        {content}
      </MobilePageFrame>
    )
  }

  if (portrait) {
    return <PushedClassroom section={section} schoolId={schoolId} closed={closed} canReopen={canReopen} trailing={trailing} />
  }

  return (
    <MobilePageFrame
      title={title}
      subtitle={subtitle}
      back={{ label: t('classrooms.phone.back'), onPress: () => navigate({ to: '/classrooms', search: { tab: undefined } as never }) }}
      trailing={trailing}
    >
      {closed && <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={canReopen} />}
      <TodayGroup section={section} schoolId={schoolId} onTake={() => go({ tab: 'progress', mode: 'attendance' })} />
      <GroupedList header={t('classrooms.phone.classGroup')}>
        <ListRow icon={Users} title={t('classrooms.tabs.people')} value={formatNumber(section.currentEnrollment)} onPress={() => go({ tab: 'people' })} />
        <ListRow icon={FileText} title={t('classrooms.tabs.classwork')} onPress={() => go({ tab: 'classwork' })} />
      </GroupedList>
      <GroupedList header={t('classrooms.phone.progressGroup')}>
        <ListRow icon={TrendingUp} title={t('classrooms.tabs.progress')} subtitle={t('classrooms.phone.progressSub')} onPress={() => go({ tab: 'progress' })} />
      </GroupedList>
    </MobilePageFrame>
  )
}

/** "Take attendance" with today's state, from the same query the attendance step reads. */
function TodayGroup({ section, schoolId, onTake }: { section: SectionResponseDto; schoolId: string; onTake: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const records = useSectionAttendanceRecords({ sectionId: section.sectionId, schoolId, date: today, enabled: !!schoolId })
  const dayStatus = useDayStatus(schoolId, today)
  const marked = records.data ?? []
  const present = summarizeByBucket(marked.map((r) => r.status as AttendanceStatus)).present
  // Taken only once every student on the roster is marked (S3-02); part way shows how far.
  const day = classroomToday({ studentCount: section.currentEnrollment ?? 0, recordedCount: new Set(marked.map((r) => r.studentId)).size })
  const status = records.isLoading
    ? undefined
    : day.state === 'taken'
      ? { tone: 'success' as const, label: t('classrooms.phone.taken', { present: formatNumber(present), total: formatNumber(day.total) }) }
      : day.state === 'in_progress'
        ? { tone: 'warning' as const, label: t('classrooms.phone.ofMarked', { recorded: formatNumber(day.recorded), total: formatNumber(day.total) }) }
        : { tone: 'warning' as const, label: t('classrooms.phone.notTaken') }
  // A day off owes no attendance: name it, and offer nothing to take (#1051).
  if (dayStatus?.school === false) {
    return (
      <GroupedList header={t('classrooms.phone.todayGroup')}>
        <ListRow icon={ClipboardCheck} title={dayStatus.name ?? t('p5.classroom.head.noSchool')} status={{ tone: 'neutral' as const, label: t('p5.classroom.attendance.noSchool') }} />
      </GroupedList>
    )
  }
  return (
    <GroupedList header={t('classrooms.phone.todayGroup')}>
      <ListRow icon={ClipboardCheck} title={t('classrooms.progress.takeAttendance')} status={status} onPress={onTake} />
    </GroupedList>
  )
}
