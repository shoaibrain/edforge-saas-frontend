/**
 * The classroom page's band (P-5 `classroom`, S11-01): the same T shape as
 * every overview, in place of the dark cover hero no other screen used.
 *
 * - The head row is today: the date, the classroom's period and its topic.
 * - The strip is the class: its faces, how many students, the room.
 * - Four columns, each with its one link: Attendance today, This month,
 *   the term's marks, and students absent three or more days.
 * - Under it, Students: the first three by roll, and "All N".
 *
 * One component serves every width: the phone's pushed screen and the
 * desktop Overview tab. Every figure comes from useClassroomGlance, whose
 * reads share their caches with the classroom's tabs; a figure that is still
 * loading or could not be read is left out, never drawn as 0.
 */
import { useMemo } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { AvatarStack, OverviewPanel, PulseBand, PulseSection, WeekTimetable, cn, weekFromMeetings, type CrayonHue } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { localDigits, periodClockLabel, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useSectionRoster } from '../../../hooks/useSections'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS, meetingsOf, type DayId } from '../../../lib/classroom-rules'
import { MIN_MARKED_SHARE } from '../../../lib/classroom-glance'
import type { ClassroomGlance } from './useClassroomGlance'
import { useEnterMarks } from './useEnterMarks'

/** The faces' crayons, in the board's order. */
const FACE_TONES: readonly CrayonHue[] = ['violet', 'orange', 'teal', 'blue']

/** How many students the Students panel lists, by roll. */
const BAND_STUDENTS = 3

export type ClassroomGo = (search: Record<string, unknown>) => void

/** A figure never breaks across lines; a sentence in its place has to, or it runs into the next column. */
const words = (text: string) => <span className="whitespace-normal">{text}</span>

export interface ClassroomBandProps {
  section: SectionResponseDto
  schoolId: string
  glance: ClassroomGlance
  /** Moves the classroom page to a tab or step (`?tab=`, `?mode=`, `?lens=`). */
  go: ClassroomGo
  /** The person may take today's attendance here. */
  canTake: boolean
  /** The person may enter this classroom's marks now. */
  canMark: boolean
  className?: string
}

function useBandText() {
  const { t, formatNumber, formatCount, i18n } = useAcademicsI18n()
  const language = i18n.language
  const k = (key: string, o?: Record<string, unknown>) => t(`p5.classroom.${key}`, o)
  const n = (value: number) => localDigits(formatNumber(value), language)
  const count = (key: string, value: number) => localDigits(formatCount(`p5.classroom.${key}`, value), language)
  return { k, n, count, language }
}

/** "1", "2", "10", then names; a roster with no roll numbers keeps its own order. */
function byRoll(a: { roll: string | null; name: string }, b: { roll: string | null; name: string }): number {
  if (a.roll && b.roll) return a.roll.localeCompare(b.roll, undefined, { numeric: true })
  if (a.roll) return -1
  if (b.roll) return 1
  return 0
}

export function ClassroomBand({ section, schoolId, glance, go, canTake, canMark, className }: ClassroomBandProps) {
  const { k, n, count, language } = useBandText()
  const enterMarks = useEnterMarks(section.sectionId, glance)
  const { today, format } = useSchoolDate()
  const subject = section.courseName?.trim() || section.courseCode || ''
  const room = section.locationRoomNumber || section.roomNumber
  const enrolled = section.currentEnrollment ?? 0
  const period = glance.period
  const month = glance.month

  // Head row: Today · Sunday 21 Mangsir · Science 10:30 · the topic.
  const headParts: string[] = [format(today, 'weekday')]
  if (glance.dayOff) headParts.push(glance.dayOff.name ?? k('head.noSchool'))
  else if (period?.kind === 'today') headParts.push(subject ? k('head.at', { subject, time: localDigits(periodClockLabel(period.start, language), language) }) : localDigits(periodClockLabel(period.start, language), language))
  else if (period?.kind === 'notToday') headParts.push(k('head.notToday'))
  if (glance.topic) headParts.push(glance.topic)

  const columns = []

  // Attendance today: none owed on a day off; Not marked (with Take attendance), or how many came.
  if (glance.dayOff) {
    columns.push(<PulseSection key="today" tone="blue" label={k('attendance.label')} value={words(k('attendance.noSchool'))} caption={glance.dayOff.name ?? undefined} />)
  } else if (glance.taken === false) {
    columns.push(
      <PulseSection
        key="today"
        tone="orange"
        label={k('attendance.label')}
        value={words(k('attendance.notMarked'))}
        go={canTake ? { label: k('attendance.take'), onClick: () => go({ tab: 'progress', mode: 'attendance' }) } : undefined}
      />,
    )
  } else if (glance.taken && glance.presentToday !== undefined) {
    columns.push(
      <PulseSection
        key="today"
        tone="teal"
        label={k('attendance.label')}
        value={n(glance.presentToday)}
        unit={k('attendance.of', { total: n(enrolled) })}
        go={{ label: k('attendance.register'), onClick: () => go({ tab: 'progress', lens: 'register' }) }}
      />,
    )
  }

  // This month: the share of school days present; left out until it is known.
  if (month && month.rate !== null) {
    const days = month.days
    // A rate over a few marked days is not the month's attendance: say how many days are marked instead (#1192).
    const thin = !!days && days.recorded / days.expected < MIN_MARKED_SHARE
    columns.push(
      <PulseSection
        key="month"
        tone="teal"
        label={k('month.label')}
        value={thin ? words(k('month.notMarked')) : `${n(month.rate)}%`}
        unit={thin ? undefined : k('month.unit')}
        caption={days && days.recorded < days.expected ? k('month.marked', { recorded: n(days.recorded), expected: n(days.expected) }) : undefined}
        go={{ label: k('month.go'), onClick: () => go({ tab: 'progress', lens: 'register' }) }}
      />,
    )
  }

  // The term's marks: entered of the class.
  if (glance.marks && glance.term) {
    columns.push(
      <PulseSection
        key="marks"
        tone="violet"
        label={glance.term.name ? k('marks.labelTerm', { term: glance.term.name }) : k('marks.label')}
        value={n(glance.marks.entered)}
        unit={k('marks.of', { total: n(glance.marks.total) })}
        caption={glance.examPaper?.kind === 'noPaper' ? k('marks.noPaper') : subject || undefined}
        go={
          canMark && glance.marks.entered < glance.marks.total
            ? { label: k('marks.enter'), onClick: enterMarks }
            : { label: k('marks.see'), onClick: () => go({ tab: 'progress' }) }
        }
      />,
    )
  }

  // Absent three or more days in a row.
  if (month) {
    columns.push(
      <PulseSection
        key="absent"
        tone="red"
        label={k('absent3.label')}
        value={n(month.absent3)}
        unit={count('absent3.unit', month.absent3)}
        go={month.absent3 > 0 ? { label: k('absent3.go'), onClick: () => go({ tab: 'people' }) } : undefined}
      />,
    )
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <PulseBand
        label={k('band', { name: subject || section.sectionName || '' })}
        head={
          <>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{k('head.today')}</b>
            {headParts.map((part) => (
              <span key={part}>
                <span aria-hidden="true">· </span>
                {part}
              </span>
            ))}
          </>
        }
        strip={
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {(glance.faces?.length || glance.names?.length) ? (
              <span aria-hidden="true">
                <AvatarStack
                  people={
                    glance.faces
                      ? glance.faces.map((f) => ({ name: f.name, src: personPicture('student', f.id) }))
                      : glance.names!.map((name) => ({ name }))
                  }
                  total={Math.max(enrolled, (glance.faces ?? glance.names!).length)}
                  on="page"
                  tones={FACE_TONES}
                  label=""
                />
              </span>
            ) : null}
            <span className="text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">
              {[count('students', enrolled), room ? k('room', { room }) : null].filter(Boolean).join(' · ')}
            </span>
          </div>
        }
      >
        {columns.length > 0 ? columns : undefined}
      </PulseBand>
      <ClassroomWeek section={section} schoolId={schoolId} />
      <ClassroomStudents section={section} schoolId={schoolId} go={go} />
    </div>
  )
}

/** The classroom's week (#1051): its meetings by day and period, with the bell's times. Left out until there is one. */
function ClassroomWeek({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { k, language } = useBandText()
  const periods = useSchoolClassPeriods(schoolId)
  const { days } = useSchoolDays(schoolId)
  const week = useMemo(() => {
    const meetings = meetingsOf(section, days).map((m) => ({ dayOfWeek: DAY_IDS.indexOf(m.dayId as DayId), classPeriodId: m.periodId }))
    return weekFromMeetings(
      [{ title: section.courseName?.trim() || section.courseCode || '', meetings }],
      periods.data?.items ?? [],
      days.map((d) => DAY_IDS.indexOf(d)),
      (weekday) => weekdayName(weekday, language, 'short'),
      (time) => localDigits(periodClockLabel(time, language), language),
    )
  }, [section, days, periods.data, language])
  if (week.cells.length === 0) return null
  return (
    <OverviewPanel title={k('week.title')}>
      <WeekTimetable label={k('week.title')} {...week} />
    </OverviewPanel>
  )
}

/** Students: the first three by roll, and the way to all of them (People). */
function ClassroomStudents({ section, schoolId, go }: { section: SectionResponseDto; schoolId: string; go: ClassroomGo }) {
  const { k, n, language } = useBandText()
  // The same read as the glance's faces: nothing is fetched twice.
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const students = useMemo(
    () =>
      (roster.data?.students ?? [])
        .map((s) => ({
          id: s.studentId,
          name: s.studentName?.trim() || s.studentNumber || '',
          roll: (s as { rollNumber?: string | null }).rollNumber ?? null,
        }))
        .sort(byRoll),
    [roster.data],
  )
  if (students.length === 0) return null
  return (
    <OverviewPanel
      title={k('students.title')}
      note={k('students.note', { count: Math.min(BAND_STUDENTS, students.length), value: n(Math.min(BAND_STUDENTS, students.length)) })}
      more={{ label: k('students.all', { value: n(students.length) }), onClick: () => go({ tab: 'people' }) }}
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {students.slice(0, BAND_STUDENTS).map((s) => (
          <li key={s.id} className="flex min-h-11 flex-col justify-center border-b-[0.5px] border-[rgb(var(--border-primary)/0.15)] py-1.5 last:border-b-0">
            <span className="text-phone-subhead font-medium text-[rgb(var(--text-primary))]">{s.name}</span>
            {s.roll && <span className="text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">{k('students.roll', { roll: localDigits(s.roll, language) })}</span>}
          </li>
        ))}
      </ul>
    </OverviewPanel>
  )
}
