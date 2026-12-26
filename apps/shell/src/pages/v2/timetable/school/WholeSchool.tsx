/**
 * Timetable (design: academics timetable/whole-school): the school's plan for a
 * day of the week, one sentence on what is wrong, and a quick look beside a
 * lesson. A teacher opens on their own week.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarDays, ChevronLeft, Printer } from 'lucide-react'
import {
  EmptyState,
  ErrorState,
  OfflineBanner,
  SearchPill,
  Skeleton,
  Tabs,
  Button,
  buttonVariants,
  useIsPhone,
  useOnlineStatus,
  MobilePageFrame,
  NoAccess,
} from '@edforge/ui'
import { schoolToday } from '@edforge/date-utils'
import { useAcadFlag } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { useSettings } from '../../../../lib/shell-context'
import { useTimetableRange } from '../../../../hooks/useTimetableRange'
import { useTouchWide } from '../../../../hooks/useTouchWide'
import { PageTitle } from '../../PageTitle'
import { useTermName } from '../../today/useTermName'
import { clock, plural } from '../../today/model/words'
import { DayList } from './DayList'
import { className, daySentence, examSentence, periodLine } from './model'
import { QuickLook } from './QuickLook'
import { useDayPlan } from './useDayPlan'
import { useExamDays } from './useExamDay'
import { useMyDay } from './useMyDay'
import { PeriodSheet } from './PeriodSheet'
import { Wall, type Picked } from './Wall'
import { Week } from './Week'
import { monthDay, schoolDays, weekOf, weekdayName } from './days'

type Lens = 'me' | 'school'

export function WholeSchool({ schoolId, teacher, leader }: { schoolId: string; teacher: boolean; leader: boolean }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const phone = useIsPhone()
  // A week is read as a range of days, which a school may not have yet: it then has the day's plan only.
  const ranged = useAcadFlag('acadSectionsSetup')
  const week = useMemo(() => weekOf(today), [today])
  const calendar = useTimetableRange(schoolId, {
    from: week[0],
    to: week[6],
    scope: 'me',
  })
  const days = useMemo(
    () => schoolDays(week, calendar.data && !calendar.hasNextPage ? calendar.nonSchoolDates : null),
    [week, calendar.data, calendar.hasNextPage, calendar.nonSchoolDates],
  )
  const [chosen, setDate] = useState<string | null>(null)
  const date = days.find((d) => d.date === (chosen ?? today))?.date ?? days[0].date
  const weekday = weekdayName(date)
  const { sittings, exam } = useExamDays(
    schoolId,
    useMemo(() => [date], [date]),
  )
  const day = useDayPlan(schoolId, date, sittings)
  const { plan, refused } = day
  const [lens, setLens] = useState<Lens>(teacher && ranged ? 'me' : 'school')
  const [find, setFind] = useState('')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [cls, setCls] = useState<string | null>(null)
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  const term = useTermName(schoolId, today)
  const mine = lens === 'me'
  const own = useMyDay(schoolId, date, mine && phone)
  const myDay = own.items
  const failed = day.failed || own.failed
  const loading = day.loading || own.loading
  const retry = () => {
    if (day.failed) day.retry()
    if (own.failed) own.retry()
  }

  const first_ = myDay[0]
  const [period, setPeriod] = useState<number | null>(null)
  const open = picked && plan.classes.find((c) => c.name === picked.cls)?.lessons[picked.period]
  const others =
    picked && open
      ? plan.classes
          .filter((c) => c.name !== picked.cls && c.lessons[picked.period]?.teachers.some((t) => open.teachers.some((o) => o.id === t.id)))
          .map((c) => c.name)
      : []
  const openWeek = (name: string) => {
    setPicked(null)
    setPeriod(null)
    setCls(name)
  }

  const first = plan.periods[0]?.start
  const last = plan.periods.at(-1)?.end
  const line = [term, !failed && plan.periods.length ? `${plural(plan.periods.length, 'period')}${first && last ? `, ${clock(first)} to ${clock(last)}` : ''}` : '']
    .filter(Boolean)
    .join(' · ')

  if (online && !loading && !failed)
    readAt.current = clock(new Date().toLocaleTimeString('en-GB', { timeZone: settings.timezone, hour: '2-digit', minute: '2-digit' }))
  // A tablet in the hand carries Print in the dock; a desktop draws it beside the title.
  const tablet = useTouchWide()
  const printable = leader && !phone && !failed && plan.classes.length > 0
  const back = teacher ? { label: 'Today', href: '/home' } : { label: 'Academics', href: '/academics' }
  // Print is no job of the class record, so a tablet's dock draws it as the page's own action beside Back:
  // the page then says it is pushed instead of saying it is a record.
  const navigate = useNavigate()
  const offerPrint = printable && tablet
  useDockPlace(offerPrint ? null : { shape: 'record', kind: 'Section (class)', back })
  useEffect(() => {
    if (!offerPrint) return
    const handle = publishPhoneChrome({
      chrome: 'pushed',
      title: 'Timetable',
      hideTabBar: false,
      pageBack: { label: back.label, onPress: () => void navigate({ to: back.href } as never) },
      secondaryAction: { label: 'Print', icon: Printer, onPress: () => window.print() },
    })
    return () => handle.release()
  }, [offerPrint, back.label, back.href, navigate])

  const body = () => {
    if (refused) return <NoAccess title="The timetable is for staff" who="Families see their child's day on Today." />
    if (failed) return <ErrorState title="The timetable couldn’t load" onRetry={retry} />
    if (loading) {
      return (
        <div aria-busy="true">
          <p className="sr-only" role="status">
            Loading the timetable…
          </p>
          <Skeleton className="mb-4 h-8 w-full max-w-105 rounded-lg" />
          <Skeleton className="mb-5 h-4.5 w-4/5" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      )
    }
    if (!plan.classes.length) {
      return (
        <EmptyState
          icon={<CalendarDays aria-hidden="true" />}
          title={`${term ?? 'This term'} has no timetable yet`}
          description={leader ? 'Set the school day’s periods, then give each class its periods and teachers.' : 'It shows here once the school has made it.'}
          action={
            leader && (
              <Link to={plan.periods.length ? '/academics/setup/classes' : '/academics/setup/day'} className={buttonVariants({ variant: 'filled', className: 'touch:text-base phone:text-base' })}>
                {plan.periods.length ? 'Set up classes' : 'Add periods'}
              </Link>
            )
          }
        />
      )
    }
    if (cls) {
      return (
        <>
          <Button variant="plain" className="mb-4 gap-2 print:hidden" onClick={() => setCls(null)}>
            <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
            Whole school
          </Button>
          <Week schoolId={schoolId} days={days} shape={plan} cls={cls} />
        </>
      )
    }
    return (
      <>
        <div className="mb-4 flex flex-wrap items-center gap-3 phone:mt-1 print:hidden">
          {teacher && ranged && (
            <Tabs
              variant="segmented"
              aria-label="Whose timetable"
              value={lens}
              onChange={(v) => setLens(v as Lens)}
              tabs={[
                { id: 'me', label: 'Your week' },
                { id: 'school', label: 'The school' },
              ]}
            />
          )}
          {!mine && (
            <Tabs
              variant="segmented"
              aria-label="Day of the week"
              value={date}
              onChange={(d) => {
                setDate(d)
                setPicked(null)
              }}
              tabs={days.map((d) => ({
                id: d.date,
                label: phone ? d.name.slice(0, 3) : d.name,
              }))}
            />
          )}
          {!mine && !phone && <span className="flex-1" />}
          {!mine && !phone && (
            <SearchPill
              value={find}
              onChange={setFind}
              placeholder="Class, teacher or room"
              label="Find a class, teacher or room"
              className="w-60 rounded-xl border-transparent bg-[rgb(var(--background-tertiary))]"
            />
          )}
        </div>
        {mine ? (
          phone ? (
            <>
              <p className="mx-1 mb-3 mt-0 text-phone-footnote leading-4.5 text-text-secondary">{`${weekday}: ${plural(myDay.length, 'class', 'classes')}${first_ ? `, the first with ${className(first_.sectionName)}${first_.startTime ? ` at ${clock(first_.startTime)}` : ''}` : ''}.`}</p>
              <DayList
                plan={plan}
                row={(i) => {
                  const p = myDay.find((x) => x.classPeriodId === plan.periods[i].id)
                  return p
                    ? {
                        title: `${p.courseName ?? ''} · ${className(p.sectionName)}`,
                        line: p.room,
                      }
                    : { title: 'Free' }
                }}
              />
            </>
          ) : (
            <Week schoolId={schoolId} days={days} shape={plan} />
          )
        ) : (
          <>
            <p className="mx-1 mb-4 mt-0 text-phone-body leading-6 text-text-primary">
              {exam && sittings.length > 0 ? examSentence(sittings, plan, `${weekday}, ${monthDay(date)}`, exam) : daySentence(plan, weekday)}
            </p>
            {phone ? (
              <>
                <DayList
                  plan={plan}
                  onOpen={setPeriod}
                  row={(i) => {
                    const l = periodLine(plan, i)
                    return {
                      title: `Period ${plan.periods[i].number}`,
                      line: l.text,
                      warn: l.warn,
                    }
                  }}
                />
                <PeriodSheet plan={plan} index={period} onClose={() => setPeriod(null)} onWeek={ranged ? openWeek : undefined} />
              </>
            ) : (
              <Wall
                plan={plan}
                label={`${weekday}, every class in every period`}
                find={find}
                picked={picked}
                onPick={setPicked}
                onWeek={ranged ? openWeek : undefined}
              >
                {picked && open && (
                  <QuickLook
                    cls={picked.cls}
                    lesson={open}
                    period={plan.periods[picked.period]}
                    weekday={weekday}
                    others={others}
                    leader={leader}
                    onClose={() => setPicked(null)}
                    onWeek={ranged ? () => openWeek(picked.cls) : undefined}
                  />
                )}
              </Wall>
            )}
          </>
        )}
      </>
    )
  }

  // The frame page already sets the margins: the phone frame's own are taken back.
  return (
    <div className="phone:-mx-4 phone:-mt-3">
      <MobilePageFrame chrome="root" title={cls ?? 'Timetable'}>
        <div data-unit="academics-timetable-whole-school">
          <div className="flex items-end gap-4">
            <div className="min-w-0 flex-1">
              <PageTitle title={cls ?? 'Timetable'} line={cls ? ['Timetable', term].filter(Boolean).join(' · ') : line || undefined} />
            </div>
            {printable && !tablet && (
              <Button variant="plain" className="mb-5 flex-none gap-2 print:hidden" onClick={() => window.print()}>
                <Printer aria-hidden="true" className="h-4.5 w-4.5" />
                Print
              </Button>
            )}
          </div>
          <OfflineBanner since={readAt.current ?? undefined} />
          {body()}
        </div>
      </MobilePageFrame>
    </div>
  )
}
