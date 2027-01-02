/**
 * A student's Today (design: shell/today/student). Latest scores shows the
 * scores teachers shared, or final marks where sharing is off. Coming up takes
 * the exam day from the school calendar: a student reads no exam list, so no
 * first paper or last day is said. A boarder's evening has no read yet.
 */
import { formatSchoolDate } from '@edforge/date-utils'
import { useAcadFlag } from '@edforge/abac'
import { useMemo, useRef, useState } from 'react'
import { CircleCheck, FileText, House, Presentation } from 'lucide-react'
import { ErrorState, OfflineBanner, OverviewBell, OverviewPair, OverviewSection, OverviewTask, Skeleton, SkeletonRow, useOnlineStatus } from '@edforge/ui'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useFramePage } from '@edforge/config/dock-place'
import { addIsoDays, localDigits, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { usePublishedCards } from '../../../hooks/usePortalScores'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { clockText } from '../clock-text'
import { PageTitle } from '../PageTitle'
import type { Words } from './model/student-today'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { useSchoolClock } from './useSchoolClock'
import { useMyRoom } from './useMyRoom'
import { NoSchool } from './NoSchool'
import { useStudentToday } from './useStudentToday'
import { useTermName, useTerms } from './useTermName'
import { roomLabel } from '../../../lib/room-label'

const EYEBROW_TILE = 'grid h-6 w-6 place-items-center rounded-[7px] bg-area-academics-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2'
/** The old portal page, still the way to every mark and to attendance until the student's own pages replace it. */
const SEE_ALL_HREF = '/student-portal'
/** Once teachers can share quiz and test scores, "See all" opens the student's Your scores. */
const SEE_SCORES_HREF = '/academics/exams/mine'

const dateText = (date: string, language: string, shape: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(language.startsWith('ne') ? 'ne-NP' : 'en-US', { ...shape, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

interface Props {
  schoolId: string
  href: (target: string, params?: Readonly<Record<string, string>>) => string | null
}

function Loading() {
  const { t } = useTranslation('portal')
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{t('studentToday.loading')}</p>
      <Skeleton className="mb-4.5 h-36 rounded-2xl" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

function Day({ schoolId, studentId, grade, href }: Props & { studentId: string; grade?: string }) {
  const { zone, unread } = useSchoolZone()
  const today = schoolToday(zone)
  const now = useSchoolClock(zone)
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const words = useMemo<Words>(() => ({ t: (key, values) => t(key, values), time: (value) => clockText(value, language), n: (value) => localDigits(String(value), language) }), [t, language])
  const cards = usePublishedCards(studentId, schoolId)
  const card = cards.data?.items[0]
  const sharing = useAcadFlag('acadScoreSharing')
  const seeAll = { label: t('studentToday.seeAll'), href: sharing ? SEE_SCORES_HREF : SEE_ALL_HREF }
  // With no marks to list, the published report card is what there is to see.
  const seeCard = { ...seeAll, href: SEE_SCORES_HREF }
  const { day, due, scores } = useStudentToday(schoolId, studentId, today, now, words, zone, grade, language, unread)
  const term = useTermName(schoolId, today)
  // The time the page's figures are from: the last moment it was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && day.state === 'ready') readAt.current = now
  // The student's Calendar lists no classes of their own, so the rest of the day opens here.
  const [wholeDay, setWholeDay] = useState(false)
  const seeDay = href('calendar/day')
  const terms = useTerms(schoolId).data
  const view = day.state === 'ready' ? day.view : null
  // That page lists this week's work, Sunday to Saturday (AssignmentList), so only those rows lead to it.
  const nextWeek = addIsoDays(today, 7 - new Date(`${today}T00:00:00Z`).getUTCDay())

  const weekdayOf = (date: string) => dateText(date, language, { weekday: 'long' })
  const calendar = href('calendar/week') ?? href('calendar/day')
  const coming = due.state === 'ready'
    ? [
        ...due.days.map((d) => ({ key: d.date, on: d.date, date: { day: t('studentToday.allDay'), date: weekdayOf(d.date) }, title: d.title, sub: d.sub as string | undefined, href: d.date < nextWeek ? SEE_ALL_HREF : undefined })),
        ...(due.exam ? [{ key: 'exam', on: due.exam.date, date: { day: due.exam.start ? words.time(due.exam.start) : t('studentToday.allDay'), date: weekdayOf(due.exam.date) }, title: due.exam.title, sub: undefined, href: calendar ?? undefined }] : []),
      ].sort((a, b) => a.on.localeCompare(b.on)).slice(0, 3)
    : []

  return (
    <>
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? words.time(readAt.current) : undefined} limits className="mb-5" />
      </div>
      {day.state === 'loading' && <Loading />}
      {day.state === 'no-school' && <NoSchool schoolId={schoolId} today={today} />}
      {view?.card && (
        <OverviewTask
          eyebrow={<><span aria-hidden="true" className={EYEBROW_TILE}><Presentation /></span>{view.card.eyebrow}</>}
          title={view.card.title}
          figure
          line={view.card.line}
          extra={view.bell && <OverviewBell mine {...view.bell} />}
        />
      )}
      <OverviewPair>
        {day.state === 'failed' && (
          <OverviewSection title={t('studentToday.yourDay')} rows={[]} error={<ErrorState size="inline" title={t('studentToday.timetableError')} onRetry={day.retry} />} />
        )}
        {view?.day && (
          <OverviewSection
            title={t('studentToday.yourDay')}
            summary={view.day.summary}
            rows={(wholeDay ? view.day.all : view.day.rows).map((r) => ({ key: r.key, date: r.time ? { day: r.time, date: r.per, now: r.now } : undefined, title: r.title, sub: r.sub, href: seeDay ?? undefined }))}
            foot={view.day.more > 0 ? { text: wholeDay ? undefined : t('studentToday.moreToday', { count: view.day.more, n: words.n(view.day.more) }), label: wholeDay ? t('studentToday.showLess') : t('studentToday.seeDay'), href: seeDay ?? undefined, onSelect: () => setWholeDay((open) => !open) } : undefined}
          />
        )}
        {scores.state === 'failed' && (
          <OverviewSection title={t('studentToday.scores')} link={seeAll} error={<ErrorState size="inline" title={t('studentToday.scoresError')} />} />
        )}
        {scores.state === 'ready' && scores.rows.length === 0 && card && (
          <OverviewSection
            title={t('studentToday.scores')}
            link={seeCard}
            rows={[{
              key: card.cardId,
              lead: <FileText aria-hidden="true" className="h-4.5 w-4.5" />,
              title: t('myScores.card'),
              sub: card.publishedAt ? formatSchoolDate(card.publishedAt, 'monthDay', { language }) : undefined,
              href: seeCard.href,
            }]}
          />
        )}
        {scores.state === 'ready' && scores.rows.length === 0 && !card && cards.isError && (
          <OverviewSection title={t('studentToday.scores')} link={seeAll} error={<ErrorState size="inline" title={t('myScores.cardsError')} />} />
        )}
        {/* "No final marks yet" only once the report cards were read and there are none. */}
        {scores.state === 'ready' && scores.rows.length === 0 && !cards.isError && cards.data && !card && (
          <OverviewSection title={t('studentToday.scores')} link={scores.shared ? undefined : seeAll}>
            <p data-scores-none="" className="m-0 flex items-center gap-2.5 rounded-2xl border-[0.5px] border-dashed border-separator px-4 py-3.5 text-sm leading-5 text-text-secondary">
              <CircleCheck aria-hidden="true" strokeWidth={1.75} className="h-5 w-5 flex-none text-[rgb(var(--state-success-fg))]" />
              {t(scores.shared ? 'studentToday.noShared' : 'studentToday.noScores')}
            </p>
          </OverviewSection>
        )}
        {scores.state === 'ready' && scores.rows.length > 0 && (
          <OverviewSection
            title={t('studentToday.scores')}
            summary={scores.shared ? t(scores.shared.thisWeek && day.state !== 'no-school' ? 'studentToday.sharedThisWeek' : 'studentToday.newestFirst') : undefined}
            rows={scores.rows.map((r) => ({
              key: r.key,
              lead: <FileText aria-hidden="true" className="h-4.5 w-4.5" />,
              title: r.title,
              sub: r.sub ?? ([terms?.find((t) => t.id === r.termId)?.name, r.day && formatSchoolDate(r.day, 'monthDay', { language })].filter(Boolean).join(' · ') || undefined),
              value: r.value,
              strong: true,
              href: seeAll.href,
            }))}
            foot={{ text: scores.shared && term ? t('myScores.soFar', { term }) : t('studentToday.thisYear'), ...seeAll }}
          />
        )}
      </OverviewPair>
      {due.state === 'failed' && (
        <OverviewSection title={t('familyToday.comingUp')} rows={[]} error={<ErrorState size="inline" title={t('studentToday.comingUpError')} />} />
      )}
      {due.state === 'ready' && (
        <OverviewSection
          title={t('familyToday.comingUp')}
          summary={!due.days.length ? t('studentToday.nothingDue') : due.exam ? t('studentToday.examsBegin', { day: weekdayOf(due.exam.date) }) : undefined}
          rows={coming.map(({ on: _on, ...row }) => row)}
          foot={due.count > 0 && calendar ? { text: t('studentToday.events', { count: due.count, n: words.n(due.count) }), label: t('studentToday.seeCalendar'), href: calendar } : undefined}
        />
      )}
    </>
  )
}

/** The way to the student's room, for a boarder at a school with the family view on. */
function MyRoomLink({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t } = useTranslation('portal')
  const { isOn } = useFeatureSwitches()
  const room = useMyRoom(schoolId, isOn('acadResidential') && isOn('acadResidentialFamily') ? studentId : null).data?.room
  if (!room) return null
  return (
    <OverviewSection
      title={t('myRoom.residence')}
      rows={[{ key: 'room', lead: <House aria-hidden="true" className="h-4.5 w-4.5" />, title: t('myRoom.title'), sub: roomLabel(room.roomName, (r) => t('myRoom.room', { room: r })), href: '/home?view=my-room' }]}
    />
  )
}

function Student({ schoolId, href }: Props) {
  const { date } = useHomeGreeting()
  useFramePage()
  const { t } = useTranslation('portal')
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  const term = useTermName(schoolId, today)
  const { studentId, studentProfile, isLoading, error, refetch } = useStudentIdentity()

  return (
    <>
      <PageTitle today title={t('familyToday.title')} line={term ? <>{date} <span className="text-text-tertiary">· {term}</span></> : date} />
      {!studentId && (
        <div data-page-offline="" className="contents">
          <OfflineBanner className="mb-5" />
        </div>
      )}
      {isLoading && <Loading />}
      {!!error && <ErrorState size="page" title={t('studentToday.recordError')} onRetry={() => void refetch()} />}
      {!isLoading && !error && !studentId && <ErrorState size="page" title={t('noStudent.title')} description={t('noStudent.body')} />}
      {studentId && <Day schoolId={schoolId} studentId={studentId} grade={(studentProfile?.currentGradeLevel as string | undefined) ?? studentProfile?.gradeLevel} href={href} />}
      {studentId && <MyRoomLink schoolId={schoolId} studentId={studentId} />}
    </>
  )
}

export function StudentPage(props: Props) {
  return (
    <PortalRoleProvider value="Student">
      <Student {...props} />
    </PortalRoleProvider>
  )
}
