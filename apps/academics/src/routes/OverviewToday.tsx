/**
 * The Academics overview (P-3 `academics` and `academics-scale`, S10-01), the
 * same page at every width. Route trace: shell academicsRoute (/academics/$)
 * → academics indexRoute (/) → routes/overview.tsx → this page.
 *
 * One band, in the list band's T shape: a head row naming the day and the
 * classrooms, the term's progress as its strip, then four figure columns,
 * each with its one link: Attendance, At risk, Exams, Students. Under it
 * (Round 4, Anchor 2): the past days with classrooms not marked (R4B-4), By grade (enrolment and today, in the school's grade
 * order) beside the exams pipeline; then Coming up from the calendar, and
 * Set up closes the page as a quiet row of links. Curriculum opens from the
 * head (it is a linked page, not a place). The per-classroom picture strip
 * is gone: at a large school it drew a tile per classroom and guessed each
 * one's grade from its name.
 *
 * The school's attendance board lives here now: the Classrooms › Attendance
 * tab is a legacy entry that lands on this page (its monthly report stays,
 * opened from the Attendance column).
 *
 * Every figure comes from useAcademicsToday; one that cannot be read is left
 * out, never drawn as 0.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BellRing, BookOpen, Building2, CalendarDays, Layers } from 'lucide-react'
import { navigateApp } from '@edforge/config/school-context-channel'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import {
  Button,
  ErrorState,
  Figure,
  MobilePageFrame,
  OverviewLinks,
  OverviewPanel,
  PageHero,
  PulseBand,
  PulseSection,
  StackBar,
  cn,
  figureAttrs,
  focusRing,
  useIsPhone,
  type OverviewLink,
} from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../components/common'
import { useActiveSchoolId } from '../stores/app.store'
import { COMING_UP_DAYS, useAcademicsToday, type AcademicsToday } from '../hooks/useAcademicsToday'
import { useAcademicsI18n } from '../lib/i18n'
import type { ComingUpItem } from '../lib/overview/academics-today'
import { ByGrade, ExamsPipeline, TermStrip } from '../components/overview/AcademicsRollup'
import { AttendanceBacklog } from '../components/overview/AttendanceBacklog'

const MONTHLY_REPORT = { to: '/classrooms', search: { tab: 'attendance', mode: 'report' } }

function useBandText() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.band.${key}`, o)
  const n = (value: number) => localDigits(formatNumber(value), i18n.language)
  return { k, n }
}

/** Curriculum, a linked page opened from the overview's head (S1). */
function CurriculumLink({ className }: { className?: string }) {
  const { k } = useBandText()
  const navigate = useNavigate()
  return (
    <a
      href="/academics/curriculum"
      onClick={(e) => {
        e.preventDefault()
        void navigate({ to: '/curriculum', search: {} as never })
      }}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] no-underline shadow-[inset_0_0_0_1px_rgb(var(--border-primary)/0.15)] hover:bg-[rgb(var(--background-tertiary))]',
        focusRing,
        className,
      )}
    >
      <BookOpen className="h-4 w-4" aria-hidden="true" />
      {k('curriculum')}
    </a>
  )
}

/** The band while its first reads are on their way: its shape, no numbers. */
function BandSkeleton() {
  const { k } = useBandText()
  const bar = 'block rounded-md bg-[rgb(var(--track))]'
  return (
    <div role="status" aria-label={k('loading')} className="grid animate-pulse grid-cols-2 gap-4 px-5 py-4 md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="flex flex-col gap-2">
          <span className={`${bar} h-3 w-20`} />
          <span className={`${bar} h-7 w-28`} />
          <span className={`${bar} h-3 w-32`} />
        </span>
      ))}
    </div>
  )
}

/** "10 classrooms": the classrooms expected today, from the day's overview. */
function classroomsFact(data: AcademicsToday, k: ReturnType<typeof useBandText>['k'], n: (v: number) => string): string | null {
  const rooms = data.rooms
  if (!rooms || rooms.length === 0) return null
  return k('classroomsCount', { count: rooms.length, n: n(rooms.length) })
}

function Band({ data }: { data: AcademicsToday }) {
  const { k, n } = useBandText()
  const navigate = useNavigate()
  const { format } = useSchoolDate()
  const go = (to: Record<string, unknown>) => () => void navigate(to as never)
  const fact = classroomsFact(data, k, n)
  const a = data.attendance
  const columns: ReactNode[] = []

  if (a.allowed && (a.noSchool || a.students || a.classrooms)) {
    const caption = a.noSchool
      ? k('attendance.noSchool')
      : [
          a.classrooms && (
            <Figure key="taken" name="classroomsTaken" value={`${a.classrooms.taken}/${a.classrooms.total}`}>
              {k('attendance.classrooms', { taken: n(a.classrooms.taken), total: n(a.classrooms.total) })}
            </Figure>
          ),
          a.students && <span key="absent">{k('attendance.absent', { count: a.students.absent, n: n(a.students.absent) })}</span>,
        ]
          .filter(Boolean)
          .flatMap((part, i) => (i === 0 ? [part] : [<span key={`dot${i}`} aria-hidden="true"> · </span>, part]))
    columns.push(
      <PulseSection
        key="attendance"
        tone="teal"
        label={k('attendance.label')}
        value={a.students ? <span {...figureAttrs('marked', `${a.students.marked}/${a.students.enrolled}`)}>{n(a.students.marked)}</span> : undefined}
        unit={a.students ? k('attendance.unit', { n: n(a.students.enrolled) }) : undefined}
        caption={caption}
        go={{ label: k('attendance.report'), href: '/academics/classrooms?tab=attendance&mode=report', onClick: go(MONTHLY_REPORT) }}
      >
        {a.students && (
          <StackBar
            label={k('attendance.bar', { marked: n(a.students.marked), enrolled: n(a.students.enrolled) })}
            parts={[
              { value: a.students.marked, tone: 'done' },
              { value: Math.max(0, a.students.enrolled - a.students.marked), tone: 'rest' },
            ]}
          />
        )}
      </PulseSection>,
    )
  }

  if (data.atRisk) {
    columns.push(
      <PulseSection
        key="atRisk"
        tone="red"
        label={k('atRisk.label')}
        value={n(data.atRisk.count)}
        unit={k('atRisk.unit', { count: data.atRisk.count })}
        caption={k(data.atRisk.thisTerm ? 'atRisk.term' : 'atRisk.year', { pct: n(LOW_ATTENDANCE_THRESHOLD) })}
        go={data.atRisk.count > 0 ? { label: k('atRisk.go'), href: '/academics/students?check=low_attendance', onClick: go({ to: '/students', search: { check: 'low_attendance' } }) } : undefined}
      />,
    )
  }

  if (data.exams) {
    const { ready, cards } = data.exams
    columns.push(
      <PulseSection
        key="exams"
        tone="violet"
        label={k('exams.label')}
        value={<Figure name="readyToPublish" value={ready}>{n(ready)}</Figure>}
        unit={k('exams.unit')}
        caption={cards ? k('exams.cards', { count: cards.count, n: n(cards.count), plus: cards.capped ? '+' : '' }) : undefined}
        go={{ label: k('exams.go'), href: ready > 0 ? '/academics/exams?flag=ready' : '/academics/exams', onClick: go({ to: '/exams', search: ready > 0 ? { flag: 'ready' } : {} }) }}
      />,
    )
  }

  if (data.students !== null) {
    columns.push(
      <PulseSection
        key="students"
        tone="blue"
        label={k('students.label')}
        value={<Figure name="students" value={data.students}>{n(data.students)}</Figure>}
        unit={k('students.unit')}
        go={{ label: k('students.go'), href: '/academics/students', onClick: go({ to: '/students', search: {} }) }}
      />,
    )
  }

  return (
    <PulseBand
      label={k('label')}
      head={
        <>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('today')}</b>
          {[format(data.today, 'weekday'), fact].filter(Boolean).map((part) => (
            <span key={part}>
              <span aria-hidden="true">· </span>
              {part}
            </span>
          ))}
        </>
      }
      strip={!data.settling && data.term ? <TermStrip term={data.term} /> : undefined}
    >
      {data.settling ? <BandSkeleton /> : columns.length > 0 ? columns : undefined}
    </PulseBand>
  )
}

function ComingUp({ items }: { items: ComingUpItem[] }) {
  const { k, n } = useBandText()
  const { format } = useSchoolDate()
  return (
    <OverviewPanel title={k('comingUp.title')} note={k('comingUp.note')} more={{ label: k('comingUp.more'), href: '/calendar', onClick: () => navigateApp('/calendar') }}>
      {items.length === 0 ? (
        <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('comingUp.none', { n: n(COMING_UP_DAYS) })}</p>
      ) : (
        <ol className="relative m-0 grid list-none grid-cols-2 gap-x-4 gap-y-4 p-0 md:grid-cols-4">
          <span aria-hidden="true" className="absolute left-1.5 right-0 top-1.5 hidden h-px bg-[rgb(var(--border-primary)/0.3)] md:block" />
          {items.map((item) => (
            <li key={item.id} className="relative flex min-w-0 flex-col gap-0.5">
              <i aria-hidden="true" className="mb-1.5 block h-3 w-3 rounded-full bg-[rgb(var(--background-primary))] shadow-[inset_0_0_0_2px_rgb(var(--tint))]" />
              <span className="text-2xs font-bold uppercase tracking-[0.05em] tabular-nums text-[rgb(var(--tint-ink))]">{format(item.start, 'monthDay')}</span>
              <b className="text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-primary))]">{item.title}</b>
              {item.end && <span className="text-phone-caption1 tabular-nums text-[rgb(var(--text-secondary))]">{k('comingUp.until', { date: format(item.end, 'monthDay') })}</span>}
            </li>
          ))}
        </ol>
      )}
    </OverviewPanel>
  )
}

function SetUp({ data }: { data: AcademicsToday }) {
  const { k } = useBandText()
  const link = (href: string) => ({ href, onClick: () => navigateApp(href) })
  const items: OverviewLink[] = [
    ...(data.can.setUpYear
      ? [
          { id: 'year', label: k('setup.year'), count: data.yearName, icon: CalendarDays, tone: 'teal' as const, ...link('/academics/setup/year') },
          { id: 'periods', label: k('setup.periods'), icon: BellRing, tone: 'blue' as const, ...link('/academics/setup/periods') },
        ]
      : []),
    ...(data.can.setUpSchool
      ? [
          { id: 'grades', label: k('setup.grades'), icon: Layers, tone: 'violet' as const, ...link('/academics/setup/grades') },
          { id: 'rooms', label: k('setup.rooms'), icon: Building2, tone: 'gold' as const, ...link('/academics/setup/rooms') },
        ]
      : []),
  ]
  if (items.length === 0) return null
  return <OverviewLinks label={k('setup.label')} items={items} />
}

export function OverviewToday() {
  const { k } = useBandText()
  const isPhone = useIsPhone()
  const schoolId = useActiveSchoolId() || ''
  const data = useAcademicsToday(schoolId)

  const body = data.failed ? (
    <ErrorState
      title={k('failed')}
      description={k('failedBody')}
      action={<Button variant="secondary" size="sm" onClick={data.retry}>{k('retry')}</Button>}
    />
  ) : data.noYear ? (
    <NoCurrentAcademicYearEmptyState />
  ) : (
    <>
      <Band data={data} />
      <AttendanceBacklog schoolId={schoolId} enabled={data.attendance.allowed} />
      {!data.settling && (data.grades.length > 0 || data.pipeline) && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          {data.grades.length > 0 && <ByGrade rows={data.grades} canAttendance={data.attendance.allowed} />}
          {data.pipeline && <ExamsPipeline pipeline={data.pipeline} />}
        </div>
      )}
      {data.comingUp && <ComingUp items={data.comingUp} />}
      <SetUp data={data} />
    </>
  )

  if (isPhone) {
    return (
      <MobilePageFrame title={k('title')} chrome="root">
        {data.can.courses && (
          <div className="-mb-2 flex justify-end">
            <CurriculumLink />
          </div>
        )}
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div data-page="academics-overview" className="flex min-h-full flex-col gap-4 p-4 lg:p-5">
      <PageHero variant="page" title={k('title')} menu={data.can.courses ? <CurriculumLink /> : undefined} className="pb-0 md:pb-0" />
      {body}
    </div>
  )
}

export default OverviewToday
