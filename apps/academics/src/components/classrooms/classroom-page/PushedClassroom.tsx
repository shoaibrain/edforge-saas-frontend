/**
 * The classroom on a phone held upright: the reference pushed screen
 * (spec #756 §6.3, board D7). "‹ Classes" and the title show from the first
 * frame (SH-5); the header reads "Grade 7 · you teach Science" over the
 * class's name, with its faces and how many students; three groups say what
 * matters today, about the class, and its progress. The dock carries back,
 * "Take attendance" while it is still to take, and "Enter marks".
 *
 * Rows have no chevron (D7); the ones with a page behind them still open it.
 * A phone on its side keeps the grouped screen in PhoneClassroom (§6.8).
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, PenLine } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { AvatarStack, GroupedList, ListRow, MobilePageFrame, cn, type CrayonHue } from '@edforge/ui'
import type { PhoneChromeAction } from '@edforge/config/phone-chrome'
import { localDigits, periodClock } from '@edforge/date-utils'
import { englishText, useAcademicsI18n, usePhoneDigits, usePhoneNumber } from '../../../lib/i18n'
import { namedGrade, sectionLetter } from '../../../lib/grade-sections'
import { classroomTitle } from '../../../lib/add-students'
import { offersEnterMarks, offersTakeAttendance } from '../../../lib/classroom-glance'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { gradeName } from '../../school/curriculum/labels'
import { className } from '../../school/classrooms/class-names'
import { ClosedClassroomBanner } from '../ClosedClassroomBanner'
import { useClassroomGlance } from './useClassroomGlance'

/** The faces' crayons, in the board's order. */
const FACE_TONES: readonly CrayonHue[] = ['violet', 'orange', 'teal', 'blue']

/** A value still loading: a bar where the words will be. */
function Pending({ wide = false }: { wide?: boolean }) {
  return <span aria-hidden="true" data-pending="" className={cn('block h-4 animate-pulse rounded bg-[rgb(var(--background-tertiary))]', wide ? 'w-40' : 'w-16')} />
}

/** A row's value at 15px, secondary; a warning in its colour at 600. */
function Value({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <span
      className={cn(
        'block max-w-[55vw] truncate text-phone-subhead tabular-nums',
        warn ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]',
      )}
    >
      {children}
    </span>
  )
}

function useBackToClasses() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  return { label: t('classrooms.pushed.back'), onPress: () => void navigate({ to: '/classrooms', search: { tab: undefined } as never }) }
}

/** Before the section is known (a link opened cold): the bar, a title placeholder and skeleton rows. */
export function PushedClassroomLoading() {
  const back = useBackToClasses()
  return (
    <MobilePageFrame chrome="pushed" title="" back={back} state="loading">
      {null}
    </MobilePageFrame>
  )
}

export interface PushedClassroomProps {
  section: SectionResponseDto
  schoolId: string
  closed: boolean
  canReopen: boolean
  /** The classroom's actions menu, for people who may edit it. */
  trailing?: ReactNode
}

export function PushedClassroom({ section, schoolId, closed, canReopen, trailing }: PushedClassroomProps) {
  const { t, formatCount, locale } = useAcademicsI18n()
  const n = usePhoneNumber()
  const digits = usePhoneDigits()
  const navigate = useNavigate()
  const back = useBackToClasses()
  const glance = useClassroomGlance(section, schoolId)
  const canTakeAttendance = usePermission('create', 'attendance')
  const gradePerms = useResourcePermissions('grades')
  const isOnStaff = useClassroomStaffWrite()
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })

  const go = (search: Record<string, unknown>) => void navigate({ search: search as never })
  const subject = section.courseName?.trim() || section.courseCode || ''
  const count = section.currentEnrollment ?? 0
  // The class, as D7 and the Classes list name it ("Class 7 B"): its grade, the one its identifier names
  // when the course spans several, and its section letter. Its own name until the course is known.
  const identifier = section.sectionNumber ?? ''
  const namesOf = (g: string) => [...new Set([gradeName(g, t), gradeName(g, englishText)])].filter((name) => name !== g)
  const grade = glance.grades && glance.grades.length > 1 ? namedGrade(identifier, glance.grades, subject, namesOf) : glance.grade
  const title = grade
    ? className({ grade, letter: sectionLetter(identifier, grade, subject, namesOf(grade)), title: classroomTitle(section) }, t, n)
    : classroomTitle(section)

  // The dock (§4.2): "Take attendance" only while it may be taken and is not; "Enter marks" beside it.
  const take: PhoneChromeAction | undefined = offersTakeAttendance({ canTake: canTakeAttendance, closed, taken: glance.taken })
    ? { label: t('classrooms.pushed.takeAttendance'), icon: Check, onPress: () => go({ tab: 'progress', mode: 'attendance' }) }
    : undefined
  const marks: PhoneChromeAction | undefined = offersEnterMarks({
    canEnter: gradePerms.create || onStaff,
    closed,
    termId: glance.term?.id ?? null,
    // Not offered until the term's marks are read: a finalized term takes no marks.
    allFinal: glance.marks ? glance.marks.allFinal : true,
    courseId: section.courseId,
    teacherId: section.primaryTeacherId,
  })
    ? { label: t('classrooms.pushed.enterMarks'), icon: PenLine, onPress: () => go({ tab: 'progress', mode: 'marks' }) }
    : undefined

  const subtitle =
    grade === undefined ? (
      <Pending wide />
    ) : (
      [grade ? digits(gradeName(grade, t)) : null, subject ? (glance.teaches ? t('classrooms.pushed.youTeach', { subject }) : subject) : null]
        .filter(Boolean)
        .join(' · ') || undefined
    )

  const dayName = (id: string) => t(`classrooms.page.days.${id}`)
  const timetable = glance.timetable
  const period = glance.period
  const room = section.locationRoomNumber || section.roomNumber
  const month = glance.month

  return (
    <MobilePageFrame
      chrome="pushed"
      title={title}
      subtitle={subtitle}
      back={back}
      trailing={trailing}
      primaryAction={take ?? marks}
      secondaryAction={take ? marks : undefined}
    >
      <div className="flex items-center gap-2.5">
        {glance.names === undefined ? (
          <span aria-hidden="true" className="flex">
            {FACE_TONES.map((tone, i) => (
              <span key={tone} className={cn('h-8 w-8 animate-pulse rounded-full bg-[rgb(var(--background-tertiary))] ring-2 ring-[rgb(var(--background-primary))]', i > 0 && '-ms-1')} />
            ))}
          </span>
        ) : (
          glance.names.length > 0 && (
            <span aria-hidden="true">
              <AvatarStack people={glance.names.map((name) => ({ name }))} total={Math.max(count, glance.names.length)} on="page" tones={FACE_TONES} label="" />
            </span>
          )
        )}
        <span className="text-sm text-[rgb(var(--text-secondary))]">{formatCount('classrooms.pushed.studentCount', count)}</span>
      </div>

      {closed && <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={canReopen} />}

      <GroupedList header={t('classrooms.pushed.today')}>
        <ListRow
          title={t('classrooms.pushed.attendance')}
          accessory="none"
          onPress={() => go({ tab: 'progress', lens: 'register' })}
          value={
            glance.taken === false ? (
              <Value warn>{t('classrooms.pushed.notTaken')}</Value>
            ) : glance.taken && glance.presentToday !== undefined ? (
              <Value>{t('classrooms.pushed.present', { present: n(glance.presentToday), total: n(count) })}</Value>
            ) : glance.attendanceFailed ? (
              <Value>—</Value>
            ) : (
              <Pending />
            )
          }
        />
        <ListRow
          title={subject ? t('classrooms.pushed.period', { subject }) : t('classrooms.pushed.periodPlain')}
          accessory="none"
          value={
            period === undefined ? (
              <Pending />
            ) : (
              <Value>
                {period.kind === 'today'
                  ? room
                    ? t('classrooms.pushed.at', { time: localDigits(periodClock(period.start), locale), room })
                    : localDigits(periodClock(period.start), locale)
                  : period.kind === 'notToday'
                    ? t('classrooms.pushed.notToday')
                    : t('classrooms.pushed.notSet')}
              </Value>
            )
          }
        />
        <ListRow
          title={t('classrooms.pushed.topic')}
          accessory="none"
          onPress={() => go({ tab: 'classwork' })}
          value={glance.topic === undefined ? <Pending /> : <Value>{glance.topic ?? t('classrooms.pushed.noneYet')}</Value>}
        />
      </GroupedList>

      <GroupedList header={t('classrooms.pushed.class')}>
        <ListRow title={t('classrooms.pushed.students')} accessory="none" onPress={() => go({ tab: 'people' })} value={<Value>{n(count)}</Value>} />
        <ListRow
          title={t('classrooms.pushed.classTeacher')}
          accessory="none"
          value={<Value>{glance.isClassTeacher ? t('classrooms.pushed.you') : section.primaryTeacherName || t('classrooms.pushed.noTeacher')}</Value>}
        />
        <ListRow
          title={t('classrooms.pushed.timetable')}
          accessory="none"
          value={
            timetable === undefined ? (
              <Pending />
            ) : (
              <Value>
                {timetable.kind === 'range'
                  ? t('classrooms.pushed.daysRange', { from: dayName(timetable.from), to: dayName(timetable.to) })
                  : timetable.kind === 'days'
                    ? timetable.days.map(dayName).join(', ')
                    : t('classrooms.pushed.notSet')}
              </Value>
            )
          }
        />
      </GroupedList>

      <GroupedList header={t('classrooms.pushed.progress')}>
        <ListRow
          title={glance.term === undefined ? <Pending wide /> : t('classrooms.pushed.marks', { what: [glance.term?.name, subject].filter(Boolean).join(' ') })}
          accessory="none"
          onPress={() => go({ tab: 'progress' })}
          value={
            glance.marks === undefined ? (
              <Pending />
            ) : glance.marks === null ? (
              <Value>—</Value>
            ) : (
              <Value warn={glance.marks.entered < glance.marks.total}>
                {t('classrooms.pushed.marksOf', { entered: n(glance.marks.entered), total: n(glance.marks.total) })}
              </Value>
            )
          }
        />
        <ListRow
          title={t('classrooms.pushed.monthAttendance')}
          accessory="none"
          onPress={() => go({ tab: 'progress', lens: 'register' })}
          value={
            month === undefined ? (
              <Pending />
            ) : (
              <Value>{month === null ? '—' : month.rate === null ? t('classrooms.pushed.noneYet') : `${n(month.rate)}%`}</Value>
            )
          }
        />
        <ListRow
          title={t('classrooms.pushed.absent3')}
          accessory="none"
          onPress={() => go({ tab: 'people' })}
          value={
            month === undefined ? (
              <Pending />
            ) : (
              <Value>{month === null ? '—' : month.absent3 === 0 ? t('classrooms.pushed.absentNone') : formatCount('classrooms.pushed.absentStudents', month.absent3)}</Value>
            )
          }
        />
      </GroupedList>
    </MobilePageFrame>
  )
}
