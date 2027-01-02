/**
 * A teacher's Today (lens "teacher", TD-3): the next class as the card with
 * the bell under it, the usual jobs, and "Your day". What isn't read yet
 * stays off; a button shows only where its page exists on uat (TD-1).
 */
import { useMemo, useRef } from 'react'
import { BookOpen, ClipboardCheck, FileText, MessageSquare, Pencil, Presentation } from 'lucide-react'
import { useAcadFlag, usePermissionCheck } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { useSchoolDocuments } from '@edforge/api-client/hooks'
import { Avatar, buttonVariants, ErrorState, JobChip, OfflineBanner, OverviewBell, OverviewNeeds, OverviewPair, OverviewPill, OverviewSection, OverviewTask, Skeleton, SkeletonRow, SkeletonRows, SkeletonStatus, useOnlineStatus, cn } from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSchoolClock } from './useSchoolClock'
import { useSeen } from './useSeen'
import { useStudentAsks } from './approvals/StudentAsks'
import { useTeacherToday } from './useTeacherToday'
import { useTermName } from './useTermName'
import type { PlaceHref } from './LeaderPage'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { NoSchool } from './NoSchool'
import { PageTitle } from '../PageTitle'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { useAuthStore } from '../../../stores/auth.store'
import { useCurrentUserProfile } from '../../../hooks/useCurrentUserAvatar'
import { PAPERS_TITLE, yourPapers } from './model/your-papers'
import { COMING_UP_TITLE } from './model/coming-up'
import { useComingUp } from './useComingUp'
import { clock, plural } from './model/words'
import { dayHref } from './day-href'
import { useSaid } from './said'

const DAY_TITLE = 'Your day'


const ROLL_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-academics-soft text-area-academics-ink"><ClipboardCheck aria-hidden="true" /></span>
const PEOPLE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-people-soft text-area-people-ink"><FileText aria-hidden="true" /></span>

// The design's .ef-tile glyph is white in every theme; --on-tint turns dark, --on-badge stays white.
const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'

const JOBS_ROW = 'mb-4.5 flex gap-2 phone:-mx-4 phone:-mt-1 phone:mb-3.5 phone:overflow-x-auto phone:px-4 phone:py-1 phone:[scrollbar-width:none] [&>*]:flex-none flex-wrap phone:flex-nowrap'

/** The classwork list, opened on a new assignment. */
const homeworkAt = (stream: string) => `${stream}?tab=classwork&mode=new&type=assignment`

export function TeacherPage({ schoolId, href }: { schoolId: string; href: PlaceHref }) {
  const { date } = useHomeGreeting()
  const { zone, unread } = useSchoolZone()
  const today = schoolToday(zone)
  useFramePage()
  const now = useSchoolClock(zone)
  // Parts with no page behind them yet: drawn only where their flag is on (the capture build), leading nowhere there.
  const scores = useAcadFlag('acadTodayEnterScores') ? '#' : null
  const messageParents = useAcadFlag('acadTodayMessageParents') ? '#' : null
  const addPaper = useAcadFlag('acadTodayAddPaper') ? '#' : null
  const check = usePermissionCheck()
  // A class's work is added only by those who may schedule; no one else is offered it.
  const canPost = check({ action: 'create', resource: 'scheduling', schoolId })
  const read = useTeacherToday(schoolId, today, now, zone, unread)
  // The time the page's figures are from: the last moment the day was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && read.state === 'ready') readAt.current = now
  // A homeroom teacher decides their own class's leave on its card (pending/today/needs-you).
  const studentLeaveOn = useFeature('acadStudentLeave')
  const asks = useStudentAsks(schoolId, today, studentLeaveOn)
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id)
  // Their staff id is on the person's own record, which the app frame reads: Today asks for it once.
  const { said } = useSaid()
  const staffId = useCurrentUserProfile().data?.staffId
  const ownPapers = useSchoolDocuments(schoolId, { staffId })
  // The server lets only the school add a paper, so a teacher gets no "Add your new license" (TD-1).
  const papers = useMemo(() => yourPapers(ownPapers.data?.items, today), [ownPapers.data, today])
  // Coming up is at the foot of the page: its reads wait until it comes into view.
  const [upRef, upSeen] = useSeen()
  const context = read.state === 'loading' ? undefined : read.context
  const up = useComingUp(schoolId, today, now, userId ?? '', upSeen ? context : undefined)
  const seeWeek = href('calendar/week') ?? href('calendar/day')

  const body = useMemo(() => {
    if (read.state === 'loading') {
      return (
        <div aria-busy="true">
          <p className="sr-only" role="status">Loading today…</p>
          <Skeleton className="mb-4.5 h-36 rounded-2xl" />
          <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
            {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
          </div>
        </div>
      )
    }
    if ((read.state === 'ready' || read.state === 'no-school') && read.noClasses) {
      return (
        <OverviewTask
          eyebrow={<><span aria-hidden="true" className={EYEBROW_TILE}><Presentation /></span>Your classes</>}
          title="You have no classes yet"
          line="Each class shows here with its time and room, and you take attendance from here. The principal or an admin adds you to the timetable."
        />
      )
    }
    if (read.state === 'no-school') {
      const stream = read.homeroom && href('classroom/stream', { sectionId: read.homeroom.sectionId })
      const post = canPost && stream && homeworkAt(stream)
      return (
        <>
          <NoSchool schoolId={schoolId} today={today} />
          {(scores || post) && (
            <nav aria-label="Your usual jobs" className={JOBS_ROW}>
              {scores && <JobChip href={scores} icon={<Pencil aria-hidden="true" />}>{said('Enter scores')}</JobChip>}
              {post && <JobChip href={post} icon={<BookOpen aria-hidden="true" />}>Give homework</JobChip>}
              {messageParents && read.homeroom && <JobChip href={messageParents} icon={<MessageSquare aria-hidden="true" />}>{`Message ${read.homeroom.name} parents`}</JobChip>}
            </nav>
          )}
        </>
      )
    }
    const home = read.homeroom
    const openClass = home && href('classroom/stream', { sectionId: home.sectionId })
    // The card stands for a request even before the register gives it anything to say.
    const ownName = read.context?.homeroom?.name
    const title = home?.view.title ?? (ownName ? `Your class, ${ownName.replace(/^Grade\s+/, '')}` : 'Your class')
    // A request for other days says nothing about today, so that child's own row stays.
    const asking = new Set(asks.rows.filter((r) => r.coversToday).map((r) => r.child))
    // The request takes the child's own row, so it says they are away (pending/today/needs-you).
    const away = new Set((home?.view.rows ?? []).filter((r) => r.sub.startsWith('Absent')).map((r) => r.studentId))
    const askRows = asks.rows.map((r) => ({
      key: r.id, title: r.title,
      body: (
        <div data-clarity-mask="true">
          {asks.draw(r.coversToday && away.has(r.child) ? { ...r, title: `${r.title} · Absent today` } : r)}
          <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-text-secondary">Approving doesn’t change attendance. It shows the leave beside today’s mark.</p>
        </div>
      ),
    }))
    // A failed read of the requests, or of the leave they become, is said on the class: it is never "no request".
    const own = read.ownClass
    const leaveRetry = own && (read.leaveUnread || asks.retry)
      ? () => { read.leaveUnread?.(); asks.retry?.() }
      : undefined
    const classRows = (home?.view.rows ?? []).filter((r) => !asking.has(r.studentId)).map((r) => {
      const face = { key: r.key, round: true, lead: <Avatar name={r.name} personKind="student" />, title: r.name }
      if (leaveRetry && r.unexplained) return { ...face, sub: 'Absent · couldn’t check leave requests just now', subTone: undefined, value: <OverviewPill onSelect={leaveRetry}>Try again</OverviewPill> }
      return { ...face, sub: r.sub, subTone: r.warning ? 'warning' as const : undefined, href: href('student-record', { studentId: r.studentId }) ?? undefined }
    })
    const leaveLine = leaveRetry && !home?.view.rows.some((r) => r.unexplained && !asking.has(r.studentId))
      ? <ErrorState size="inline" title="Couldn’t check leave requests just now." onRetry={leaveRetry} />
      : null
    const classLine = read.classFailed && <ErrorState size="inline" title="Couldn't load attendance." onRetry={read.classFailed} />
    const yourClass = (home || asks.rows.length > 0 || leaveLine || classLine) && (
      <OverviewSection
        title={title}
        summary={[home?.view.summary, asks.waiting > 0 && `${plural(asks.waiting, 'leave request waits', 'leave requests wait')} for you.`].filter(Boolean).join(' ') || undefined}
        // As drawn: the child nobody has explained, then the requests to decide, then the rest.
        rows={[...classRows.filter((r) => r.subTone), ...askRows, ...classRows.filter((r) => !r.subTone)]}
        foot={home && openClass ? { text: home.view.foot, label: `Open ${title.replace('Your class, ', '')}`, href: openClass } : undefined}
      >
        {classLine}
        {leaveLine}
      </OverviewSection>
    )
    if (read.state === 'failed') {
      return (
        <OverviewPair>
          <OverviewSection title={said(DAY_TITLE)} rows={[]} error={<ErrorState size="inline" title={`Couldn't load your timetable.${up.state !== 'failed' ? ' The rest of Today is up to date.' : ''}`} onRetry={read.retry} />} />
          {yourClass}
        </OverviewPair>
      )
    }
    const { card, bell, day, unmarked } = read.view
    const roll = card?.takeAttendance ? href('take-attendance/roll#period', { sectionId: card.sectionId }) : null
    const room = card && href('classroom/stream', { sectionId: card.sectionId })
    const homework = canPost && room && homeworkAt(room)
    const seeDay = href('calendar/day')
    return (
      <>
        <OverviewNeeds title="Attendance not taken" rows={unmarked.map((u) => {
          const to = href('take-attendance/roll#period', { sectionId: u.sectionId })
          return { key: u.key, tile: ROLL_TILE, title: u.title, sub: u.sub, action: to ? <OverviewPill href={to}>Take attendance</OverviewPill> : undefined, open: to ? { href: to, label: 'Take attendance' } : undefined }
        })} />
        {read.attendanceFailed && <ErrorState size="inline" title="Couldn't load attendance." onRetry={read.attendanceFailed} />}
        {read.unchecked && <ErrorState size="inline" title="Couldn't check which classes take attendance." onRetry={read.unchecked} />}
        {card && (
          <OverviewTask
            eyebrow={<><span aria-hidden="true" className={EYEBROW_TILE}><Presentation /></span>{card.eyebrow}</>}
            title={card.title}
            figure
            line={card.line}
            extra={bell && <OverviewBell mine {...bell} />}
            action={roll && <a className={cn(buttonVariants({ variant: 'filled' }), 'touch:text-base phone:text-base')} href={roll}>{said('Take attendance')}</a>}
          />
        )}
        {homework && (
          <nav aria-label="Your usual jobs" className={JOBS_ROW}>
            <JobChip href={homework} icon={<BookOpen aria-hidden="true" />}>Give homework</JobChip>
            {scores && <JobChip href={scores} icon={<Pencil aria-hidden="true" />}>{said('Enter scores')}</JobChip>}
            {messageParents && home && <JobChip href={messageParents} icon={<MessageSquare aria-hidden="true" />}>{`Message ${home.view.title.replace('Your class, ', '')} parents`}</JobChip>}
          </nav>
        )}
        {(day || yourClass) && (
          <OverviewPair>
            {day && (
              <OverviewSection
                title={said(DAY_TITLE)}
                summary={day.summary}
                rows={day.rows.map((r) => ({
                  key: r.key, date: r.time ? { day: r.time, date: r.per, now: r.now } : undefined, title: r.title, sub: r.sub,
                  href: href('classroom/stream', { sectionId: r.sectionId }) ?? undefined,
                }))}
                foot={day.more > 0 && seeDay ? { text: `${day.more} more today`, label: 'See the day', href: seeDay } : undefined}
              />
            )}
            {yourClass}
          </OverviewPair>
        )}
      </>
    )
  }, [read, href, scores, messageParents, asks, said, up.state, schoolId, today, canPost])

  return (
    <>
      <PageTitle today title={said('Today')} line={term ? <>{date} <span className="text-text-tertiary">· {term}</span></> : date} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} limits className="mb-5" />
      </div>
      {body}
      {read.state !== 'loading' && (
        <OverviewNeeds title={PAPERS_TITLE} rows={papers.map((p) => ({
          key: p.key, tile: PEOPLE_TILE, title: p.title, sub: p.sub,
          action: addPaper ? <OverviewPill href={addPaper}>Add your new license</OverviewPill> : undefined,
          open: addPaper ? { href: addPaper, label: 'Add your new license' } : undefined,
        }))} />
      )}
      <span ref={upRef} aria-hidden="true" />
      {(up.state === 'loading' || (!upSeen && !!context)) && (
        <OverviewSection title={said(COMING_UP_TITLE)} rows={[]}>
          <SkeletonStatus><SkeletonRows rows={2} /></SkeletonStatus>
        </OverviewSection>
      )}
      {up.state === 'failed' && (
        <OverviewSection title={said(COMING_UP_TITLE)} rows={[]} error={<ErrorState size="inline" title={`Couldn't load what's coming up.${read.state !== 'failed' && !(read.state === 'ready' && read.attendanceFailed) ? ' The rest of Today is up to date.' : ''}`} onRetry={up.retry} />} />
      )}
      {up.state === 'ready' && up.view && (
        <OverviewSection
          title={said(COMING_UP_TITLE)}
          summary={'noClasses' in read && read.noClasses ? 'What the whole staff has next.' : up.view.summary}
          rows={up.view.rows.map((r) => ({ key: r.key, date: { day: r.time, date: r.per }, title: r.title, sub: r.sub, href: dayHref(href('calendar/day'), r.on) }))}
          foot={seeWeek ? { text: `${up.view.count} events in the next 7 days`, label: 'See the calendar', href: seeWeek } : undefined}
        />
      )}
    </>
  )
}
