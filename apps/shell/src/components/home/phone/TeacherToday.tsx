/**
 * Teacher Today on a phone on its side (#717 spec §10.2); upright it is
 * PortraitToday's card row. The next class still to mark with "Take
 * attendance" one tap from launch, then the teacher's classes with today's
 * status. There is no timetable or birthday data yet, so neither is shown.
 */
import { useMemo } from 'react'
import { ClipboardCheck, Presentation } from 'lucide-react'
import { MobileCardList, MobileCardRow, StatusBadge, TodayCard } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useHomeAcademicYear,
  useHomeTeacherSections,
  useSectionAttendanceItems,
  useTodayAttendance,
} from '../../../hooks/useHomeData'
import { classroomName } from '../../../services/home.service'
import type { SectionAttendanceItem } from '../../../hooks/useHomeData'
import { classAttendanceHref } from '../../../lib/today-moments'
import { RowIcon, TodayCardSkeleton, TodayPage, TodaySection } from './parts'
import { useGo, useNum } from './hooks'

interface TeacherClass {
  id: string
  name: string
  students: number
  /** Today's roll; undefined when the class is not expected to take attendance today. */
  today?: SectionAttendanceItem
}

export function TeacherToday({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const num = useNum()
  const { data: year } = useHomeAcademicYear(schoolId)
  const yearId = year?.yearId
  const mine = useHomeTeacherSections(schoolId, yearId)
  const attendance = useSectionAttendanceItems(schoolId, yearId)
  const today = useTodayAttendance(schoolId, yearId)

  const classes = useMemo<TeacherClass[]>(() => {
    const byId = new Map(attendance.sections.map((s) => [s.sectionId, s]))
    return mine.sections.map((s) => ({
      id: s.sectionId,
      name: classroomName(s),
      students: s.currentEnrollment,
      today: byId.get(s.sectionId),
    }))
  }, [mine.sections, attendance.sections])

  const students = (count: number) => t('phoneToday.teacher.students', { count, n: num(count) })
  const next = classes.find((c) => c.today && c.today.status !== 'taken')
  const loading = mine.isLoading || (classes.length > 0 && attendance.isLoading)

  let hero
  if (loading) {
    hero = <TodayCardSkeleton label={t('phoneToday.loading')} />
  } else if (classes.length === 0) {
    hero = <TodayCard title={t('phoneToday.teacher.noClasses')} subtitle={t('phoneToday.teacher.noClassesSub')} />
  } else if (today.status === 'no_school') {
    hero = <TodayCard title={t('phoneToday.noSchool')} subtitle={t('phoneToday.noSchoolSub')} />
  } else if (next?.today) {
    const recordedCount = next.today.recordedCount ?? 0
    const studentCount = next.today.studentCount ?? next.students
    hero = (
      <TodayCard
        eyebrow={t('phoneToday.teacher.toTake')}
        pill={
          next.today.status === 'partial'
            ? t('phoneToday.teacher.partial', { recorded: num(recordedCount), total: num(studentCount) })
            : undefined
        }
        title={next.name}
        subtitle={students(studentCount)}
        action={{ label: t('phoneToday.teacher.takeAttendance'), icon: ClipboardCheck, href: classAttendanceHref(next.id), onPress: go(classAttendanceHref(next.id)) }}
      />
    )
  } else if (today.status === 'failed' || today.status === 'refused') {
    hero = (
      <TodayCard
        eyebrow={t('phoneToday.teacher.yourClasses')}
        title={t('phoneToday.teacher.classes', { count: classes.length, n: num(classes.length) })}
        subtitle={t('phoneToday.attendanceUnavailable')}
      />
    )
  } else {
    hero = <TodayCard eyebrow={t('phoneToday.teacher.today')} title={t('phoneToday.teacher.allMarked')} subtitle={t('phoneToday.teacher.allMarkedSub')} />
  }

  return (
    <TodayPage>
      {hero}
      {classes.length > 0 && (
        <TodaySection title={t('phoneToday.teacher.yourClasses')}>
          <MobileCardList
            aria-label={t('phoneToday.teacher.yourClasses')}
            items={classes}
            getKey={(c) => c.id}
            state="ready"
            empty={{ title: t('phoneToday.teacher.noClasses') }}
            renderRow={(c) => (
              <MobileCardRow
                leading={<RowIcon icon={Presentation} />}
                title={c.name}
                meta={students(c.students)}
                trailing={<ClassStatus today={c.today} />}
                href={`/academics/classrooms/${c.id}`}
                onPress={go(`/academics/classrooms/${c.id}`)}
              />
            )}
          />
        </TodaySection>
      )}
    </TodayPage>
  )
}

function ClassStatus({ today }: { today?: SectionAttendanceItem }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  if (!today) return null
  if (today.status === 'taken') return <StatusBadge tone="success" size="sm">{t('phoneToday.teacher.marked')}</StatusBadge>
  if (today.status === 'partial') {
    return (
      <StatusBadge tone="warning" size="sm">
        {t('phoneToday.teacher.partial', { recorded: num(today.recordedCount ?? 0), total: num(today.studentCount ?? 0) })}
      </StatusBadge>
    )
  }
  return <StatusBadge tone="neutral" size="sm">{t('phoneToday.teacher.notMarked')}</StatusBadge>
}
