/**
 * The Academics overview, landing v3 (spec section 6), the same page at every
 * width. Route trace: shell academicsRoute (/academics/$) → academics
 * indexRoute (/) → routes/overview.tsx → this page. Blocks in order: the term
 * card, Attendance today (grade grid), Needs you, Exams this year, Coming up.
 * Curriculum opens from the head; Set up closes the page as a quiet link.
 * Every figure comes from useAcademicsToday; one that cannot be read is left
 * out, never drawn as 0.
 */
import { useNavigate } from '@tanstack/react-router'
import { BookOpen, ListChecks } from 'lucide-react'
import { navigateApp } from '@edforge/config/school-context-channel'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { localDigits } from '@edforge/date-utils'
import { Button, ErrorState, MobilePageFrame, OverviewLinks, PageHero, cn, focusRing, useIsPhone, type OverviewLink } from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../components/common'
import { useActiveSchoolId } from '../stores/app.store'
import { useAcademicsToday, type AcademicsToday } from '../hooks/useAcademicsToday'
import { useAttendanceBacklog } from '../hooks/useAttendanceBacklog'
import { useAcademicsI18n } from '../lib/i18n'
import { TermStrip } from '../components/overview/AcademicsRollup'
import { AttendanceToday, ComingUpList, ExamsThisYear, NeedsYou } from '../components/overview/LandingBlocks'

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

function SetUp({ data }: { data: AcademicsToday }) {
  const { k } = useBandText()
  const link = (href: string) => ({ href, onClick: () => navigateApp(href) })
  const items: OverviewLink[] =
    data.can.setUpYear || data.can.setUpSchool
      ? [{ id: 'setup', label: k('setup.hub'), count: data.yearName, icon: ListChecks, tone: 'teal' as const, ...link('/academics/setup') }]
      : []
  if (items.length === 0) return null
  return <OverviewLinks label={k('setup.label')} items={items} />
}

export function OverviewToday() {
  const { k } = useBandText()
  const isPhone = useIsPhone()
  const schoolId = useActiveSchoolId() || ''
  const data = useAcademicsToday(schoolId)

  const backlog = useAttendanceBacklog(schoolId, data.attendance.allowed)
  const navigate = useNavigate()
  const go = (to: Record<string, unknown>) => () => void navigate(to as never)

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
      {!data.settling && data.term && (
        <div className="rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3.5">
          <TermStrip term={data.term} />
        </div>
      )}
      {data.attendance.allowed && !data.settling && (
        <AttendanceToday grades={data.grades} marked={data.attendance.students?.marked ?? null} enrolled={data.attendance.students?.enrolled ?? null} />
      )}
      <NeedsYou
        atRisk={data.atRisk}
        threshold={LOW_ATTENDANCE_THRESHOLD}
        backlog={backlog.state === 'ready' ? { missing: backlog.missing, windowDays: backlog.windowDays } : null}
        onAtRisk={go({ to: '/students', search: { check: 'low_attendance' } })}
        onBacklog={go(MONTHLY_REPORT)}
      />
      {data.pipeline && <ExamsThisYear pipeline={data.pipeline} onOpen={(stage) => void navigate({ to: '/exams', search: (stage === 'built' ? { flag: 'ready' } : {}) as never })} />}
      {data.comingUp && <ComingUpList items={data.comingUp} onOpen={() => navigateApp('/calendar')} />}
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
