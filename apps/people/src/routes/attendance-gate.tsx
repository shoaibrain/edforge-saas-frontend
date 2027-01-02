/**
 * Gate times (/people/attendance?view=gate): screen pending-devices-punches.
 * Who came through the gate when this morning, for staff and for students.
 * Read only: staff taps never mark staff attendance.
 */
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, UserCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useIsSchoolLead } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useStudentList } from '@edforge/api-client/hooks'
import { isRefusal } from '@edforge/api-client/errors'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTenantContext } from '@edforge/forms'
import {
  Button,
  ErrorState,
  FilterPill,
  FreshLine,
  MobilePageFrame,
  NoAccess,
  PageActions,
  PageHero,
  Segmented,
  Skeleton,
  SkeletonRows,
  SkeletonStatus,
  cn,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
} from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { useGatePunches, usePeopleRoster, useSchoolClosedDays, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../hooks/usePeopleData'
import { TileButton } from '../components/people-ui/kit'
import { StaffAvatar } from '../components/people-ui/StaffAvatar'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { GateLine } from '../components/attendance/GateLine'
import {
  addDays,
  classKey,
  covers,
  gateClasses,
  gateDay,
  gateWindow,
  isTaken,
  jobKey,
  jobWords,
  leaveTypeKey,
  minutesOf,
  wallTime,
  weekdayOf,
  type AttendanceSearch,
  type GatePerson,
  type GateTap,
} from '../lib/people'

const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] dark:border-[0.5px] dark:border-[rgb(var(--separator))]'
// A list group's corners are a step tighter than a card's (kit `.ef-group`).
const GROUP = 'overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))] [&>li+li]:border-t [&>li+li]:border-[rgb(var(--separator))]'
const HEAD = 'flex items-baseline gap-3 px-4 pb-1.5 text-phone-footnote font-semibold leading-4.5 text-text-secondary'
const TIMES = 'ml-auto grid grid-cols-[4.75rem] gap-x-3 text-right tabular-nums whitespace-nowrap md:grid-cols-[4.75rem_4.75rem]'
/** The Today pill and the day stepper's round buttons (kit `.ef-pill.on-page`, `.pcirc`). The next arrow is drawn at full strength on today. */
const PILL =
  'h-9 touch:h-11 rounded-full bg-background-secondary text-sm font-medium leading-5.5 text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] hover:bg-background-tertiary'
const ROUND = 'ef-glass-clear-control ef-press relative grid h-9 w-9 flex-none place-items-center rounded-full border-0 text-[rgb(var(--text-primary))] after:absolute after:-inset-1 after:content-[""]'
const STAFF_MORNING = { from: 390, to: 600 }
const STUDENT_MORNING = { from: 510, to: 600 }
/** The whole school's bars start ten minutes sooner, as drawn. */
const WHOLE_MORNING = { from: 500, to: 600 }

export default function AttendanceGatePage() {
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const { t } = useTranslation('people')
  const switches = useFeatureSwitches()
  if (!schoolId) return null
  if (!isLead) return <NoAccess page={t('gateTimes.title')} title={t('gateTimes.noAccess')} who={t('attendance.leadsOnly')} />
  const on = switches.isOn('acadDevices')
  return <Gate key={schoolId} schoolId={schoolId} on={on} asking={!on && switches.status === 'loading'} />
}

function Gate({ schoolId, on, asking }: { schoolId: string; on: boolean; asking: boolean }) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const { today, format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const phone = useIsPhone()
  // In the hand (phone, iPad) the page's job is the dock's (DK-16).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const online = useOnlineStatus()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const time = useCallback((minutes: number, bare?: boolean) => wallTime(minutes, i18n.language, bare), [i18n.language])
  const n = (v: number) => localDigits(v, i18n.language)
  const students = search.who === 'students'
  const date = search.date && search.date <= today ? search.date : today
  const set = (patch: Partial<AttendanceSearch>) => void navigate({ to: '/attendance', search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })

  const shortDay = (day: string) => `${weekdayName(weekdayOf(day), i18n.language, 'short')}, ${format(day, 'monthDay')}`
  const schoolDays = useSchoolDays(schoolId)
  const closed = useSchoolClosedDays(schoolId, addDays(date, -14), date, on)
  const previous = useMemo(() => {
    for (let back = 1; back <= 14; back += 1) {
      const day = addDays(date, -back)
      if (schoolDays.includes(weekdayOf(day)) && !closed.has(day)) return day
    }
    return addDays(date, -1)
  }, [date, schoolDays, closed])
  const next = useMemo(() => {
    for (let day = addDays(date, 1), i = 0; i < 14 && day < today; day = addDays(day, 1), i += 1) if (schoolDays.includes(weekdayOf(day))) return day
    return today
  }, [date, today, schoolDays])

  const punches = useGatePunches(schoolId, date, students ? 'student' : 'staff', on)
  const roster = usePeopleRoster(schoolId, {})
  const leave = useSchoolLeave(schoolId, date, date, on && !students)
  const attendance = useStaffAttendance(schoolId, date, date, on && !students)
  const list = useStudentList(schoolId, { include: ['classSection'], status: 'active', limit: 200 }, { canRead: on && students })
  const config = useSchoolConfig(schoolId)
  const { hasMore, loadingMore, moreFailed, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])

  const staffPeople: GatePerson[] = useMemo(
    () =>
      roster.rows
        .filter((r) => r.today.kind !== 'left')
        .map((r) => ({ id: r.id, name: r.name, sub: jobWords(t(jobKey(r.staff.role), { defaultValue: r.staff.role }), r.staff.title, r.staff.role), photoUrl: r.staff.photoUrl })),
    [roster.rows, t],
  )
  const kids = useMemo(
    () => list.rows.map((s) => ({ id: s.studentId, name: [s.firstName, s.lastName].filter(Boolean).join(' '), sub: s.studentNumber ?? '', grade: s.currentGradeLevel ?? '', section: s.classSection ?? '' })),
    [list.rows],
  )
  const classes = useMemo(() => gateClasses(kids, []), [kids])
  const chosen = students ? classes.find((c) => c.key === search.class) : undefined
  const people = students ? (chosen ? kids.filter((k) => classKey(k.grade, k.section) === chosen.key) : kids) : staffPeople
  const whole = students && !chosen
  // The school day's start, for students and staff alike: no start time is kept per person.
  const due = minutesOf(config.data?.startTime)
  // Students are late by the bell; staff by what the day's attendance record says, never by a tap.
  const marked = attendance.data?.days.find((d) => d.date === date)
  const { inn, away } = useMemo(() => {
    const lateStaff = new Set(marked?.entries.filter((e) => e.status === 'late').map((e) => e.staffId))
    return gateDay(people, punches.data?.items ?? [], (id, at) => (students ? due !== null && at > due : lateStaff.has(id)))
  }, [people, punches.data, students, due, marked])
  const classLabel = (grade: string, section: string) => {
    if (!grade) return t('gateTimes.noClass')
    return /^\d+$/.test(grade) ? t('gateTimes.class', { grade: n(Number(grade)), section }).trim() : `${grade} ${section}`.trim()
  }

  const peopleReady = !config.isPending && (students ? list.state === 'ready' && !list.hasMore : roster.ready && !leave.isPending && !attendance.isPending)
  const failed =
    (punches.isError && !punches.data) ||
    (students ? list.state === 'failed' || list.moreFailed : (!!roster.error && !roster.rows.length) || (leave.isError && !leave.data) || (attendance.isError && !attendance.data))
  const refused = isRefusal(punches.error)
  const loading = asking || (on && !failed && (punches.isPending || !peopleReady))
  const retry = () => {
    void punches.refetch()
    if (students) list.refetch()
    else {
      roster.refetch()
      void leave.refetch()
      void attendance.refetch()
    }
  }

  const title = t('gateTimes.title')
  const markStaff = () => void navigate({ to: '/attendance', search: (date === today ? {} : { date }) as never })
  // Under a card that asks or explains, neither the head nor the dock holds the job.
  const taps = on && !loading && !failed && !!punches.data?.items.length
  useDockPlace({
    shape: 'list',
    kind: title,
    jobs: !phone && touch && !students && taps ? { [t('gateTimes.markStaff')]: { onPress: markStaff, icon: UserCheck } } : {},
  })
  const headerMark = !phone && !touch && !students && taps
  const sub = t('gateTimes.sub', { day: `${weekdayName(weekdayOf(date), i18n.language)}, ${format(date, 'medium')}` })
  const head = (
    <PageHero
      variant="page"
      title={title}
      description={sub}
      descriptionBelow
      menu={
        headerMark && (
          <PageActions
            primary={
              <TileButton solid icon={<UserCheck />} onClick={markStaff}>
                {t('gateTimes.markStaff')}
              </TileButton>
            }
          />
        )
      }
    />
  )

  const bar = (
    <div className="mb-0.5 flex flex-wrap items-center gap-2.5">
      <Segmented
        aria-label={t('gateTimes.whose')}
        value={students ? 'students' : 'staff'}
        onChange={(v) => set({ who: v === 'students' ? 'students' : undefined, class: undefined })}
        options={[
          { value: 'staff', label: t('gateTimes.staff') },
          { value: 'students', label: t('gateTimes.students') },
        ]}
      />
      {students && classes.length > 0 && (
        <FilterPill
          bare
          filter={{ key: 'class', label: t('gateTimes.classPick'), all: t('gateTimes.allClasses'), choices: classes.map((c) => ({ value: c.key, label: classLabel(c.grade, c.section) })) }}
          value={chosen?.key}
          onChange={(v) => set({ class: v })}
        />
      )}
      <span className="flex-1" />
      <span className="flex items-center gap-2">
        <button type="button" className={ROUND} aria-label={`${weekdayName(weekdayOf(previous), i18n.language)}, ${format(previous, 'monthDay')}`} onClick={() => set({ date: previous })}>
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <button type="button" className={cn(PILL, 'px-4')} onClick={() => set({ date: undefined })}>
          {date === today ? t('gateTimes.today') : shortDay(date)}
        </button>
        <button type="button" className={ROUND} aria-label={t('gateTimes.nextDay')} aria-disabled={date >= today || undefined} onClick={() => date < today && set({ date: next === today ? undefined : next })}>
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </span>
    </div>
  )

  const startLine = (at: number) => ({ at, label: t(students ? 'gateTimes.bell' : 'gateTimes.staffStart', { time: time(at) }) })

  const body = () => {
    if (!on && !asking)
      return <Calm title={t('gateTimes.off.title')}>{t('gateTimes.off.body')}</Calm>
    if (refused)
      return (
        <>
          {bar}
          <Calm title={t('gateTimes.refused.title')}>{t('gateTimes.refused.body')}</Calm>
        </>
      )
    if (loading)
      return (
        // The sentence, the as-of line, the chart and the list, as drawn.
        <SkeletonStatus>
          <Skeleton className="mb-4.5 h-9 w-55 rounded-[10px]" />
          <Skeleton className="mb-4.5 h-6 w-1/2" />
          <Skeleton className="mb-6 h-52.5 w-full rounded-2xl" />
          <SkeletonRows rows={phone ? 7 : 9} kind="people" className="[&>*+*]:border-t-0" />
        </SkeletonStatus>
      )
    if (failed) return <ErrorState title={t(date === today ? 'gateTimes.error' : 'gateTimes.errorPast')} description={t('gateTimes.errorBody')} onRetry={retry} />
    if (!punches.data?.items.length)
      return (
        <>
          {bar}
          <div>
            <p className="ef-display max-w-[40ch] text-xl leading-6.5 text-text-primary md:text-2xl md:leading-7.5">{t(date === today ? 'gateTimes.empty.today' : 'gateTimes.empty.past')}</p>
            <p className="mt-1.5 text-phone-footnote leading-4.5 text-text-secondary">{t('gateTimes.empty.how')}</p>
          </div>
          <div aria-hidden="true" className={cn(CARD, 'px-5 pb-3 pt-4.5 opacity-50')}>
            <GateLine taps={[]} from={390} to={600} due={due !== null && due > 390 && due < 600 ? startLine(due) : null} ticks={[390, 480, 600]} time={time} label="" />
          </div>
          <Calm title={t('gateTimes.empty.readers')}>{t('gateTimes.empty.meanwhile')}</Calm>
        </>
      )

    const morning = !students ? STAFF_MORNING : whole ? WHOLE_MORNING : STUDENT_MORNING
    const span = gateWindow(
      inn.map((r) => r.in),
      due === null ? morning : { from: Math.min(morning.from, due - 60), to: Math.max(morning.to, due + 30) },
    )
    const every = phone && !students ? 60 : 30
    const ticks: number[] = []
    for (let m = Math.ceil(span.from / every) * every; m <= span.to; m += every) ticks.push(m)
    const late = inn.filter((r) => r.late)
    const day = date === today ? t('gateTimes.thisMorning') : t('gateTimes.onDay', { day: shortDay(date) })
    const count = chosen
      ? t(date === today ? 'gateTimes.leadClassToday' : 'gateTimes.leadClass', { in: n(inn.length), all: n(people.length), class: classLabel(chosen.grade, chosen.section), day })
      : t(students ? 'gateTimes.leadStudents' : 'gateTimes.leadStaff', { in: n(inn.length), all: n(people.length), day })
    const firstNames = (who: readonly GateTap[]) => who.map((r) => r.name.split(' ')[0]).join(t('gateTimes.and'))
    // A record can call someone late whose tap is not after the school's start: the sentence counts only those it is true of.
    const past = due === null ? [] : late.filter((r) => r.in > due)
    let after = ''
    if (due !== null && past.length) {
      const start = time(due, true)
      if (past.length > 2) after = t(students ? 'gateTimes.afterCount' : 'gateTimes.afterStaffCount', { n: n(past.length), bell: start })
      else if (students) after = t('gateTimes.afterNamed', { names: firstNames(past), bell: start })
      else if (past.length === 2) after = t('gateTimes.afterStaffNamed', { names: firstNames(past), bell: start })
      else after = t('gateTimes.afterStaffOne', { name: past[0]!.name, at: time(past[0]!.in), bell: start })
    }
    const lateKey = students ? 'gateTimes.key.after' : due !== null && past.length === late.length ? 'gateTimes.key.afterStart' : 'gateTimes.key.markedLate'

    const onLeave = new Map((leave.data?.items ?? []).filter((l) => isTaken(l.status) && covers(l, date)).map((l) => [l.staffId, l]))
    const why = (p: GatePerson) => {
      const l = students ? undefined : onLeave.get(p.id)
      return l ? t('gateTimes.onLeave', { type: t(leaveTypeKey(l.leaveType, archetype)).toLowerCase() }) : t(date === today ? 'gateTimes.noTapToday' : 'gateTimes.noTap')
    }

    const tapped = (
      <section aria-label={t('gateTimes.tappedIn', { n: n(inn.length) })}>
        <div className={HEAD}>
          <span>{t('gateTimes.tappedIn', { n: n(inn.length) })}</span>
          <span className={cn(TIMES, 'leading-5 max-md:hidden')}>
            <span>{t('gateTimes.firstIn')}</span>
            <span>{t('gateTimes.lastOut')}</span>
          </span>
        </div>
        <ul className={GROUP}>
          {inn.map((r) => (
            <Row key={r.id} person={r}>
              <span className={cn(TIMES, 'text-sm leading-5')}>
                <span className={cn(r.late && 'font-semibold text-[rgb(var(--state-warning-fg))]')}>{time(r.in)}</span>
                <span className={cn('max-md:text-phone-footnote max-md:text-text-secondary', r.out === null && 'text-text-tertiary')}>{r.out === null ? t('gateTimes.noOut') : time(r.out)}</span>
              </span>
            </Row>
          ))}
        </ul>
      </section>
    )
    const side = (
      <div className="flex flex-col gap-5">
        {!whole && away.length > 0 && (
          <section aria-label={t('gateTimes.noTapHead', { n: n(away.length) })}>
            <div className={HEAD}>{t('gateTimes.noTapHead', { n: n(away.length) })}</div>
            <ul className={GROUP}>
              {away.map((p) => (
                <Row key={p.id} person={{ ...p, sub: why(p) }} />
              ))}
            </ul>
          </section>
        )}
        <div className={cn(CARD, 'px-4.5 py-4 text-sm leading-5 text-text-secondary')}>
          <b className="mb-1 block font-semibold text-text-primary">{t(students ? 'gateTimes.note.students' : 'gateTimes.note.staff')}</b>
          {whole ? t('gateTimes.note.wholeBody', { n: n(away.length) }) : t(students ? 'gateTimes.note.studentsBody' : 'gateTimes.note.staffBody')}
          {phone && !students && (
            <Button variant="filled" size="lg" className="mt-3 w-full leading-5 [&_svg]:size-5" onClick={markStaff}>
              <UserCheck className="size-5" aria-hidden="true" />
              {t('gateTimes.markStaff')}
            </Button>
          )}
        </div>
      </div>
    )
    const rows = whole ? gateClasses(kids, inn) : []

    return (
      <>
        {bar}
        <div className="-mb-0.5">
          <p className="ef-display max-w-[40ch] text-xl leading-6.5 text-text-primary md:text-2xl md:leading-7.5">{[count, after].filter(Boolean).join(' ')}</p>
          <div className="mt-1.5">{online ? <FreshLine asOf={punches.dataUpdatedAt || null} /> : <OfflineFresh asOf={punches.dataUpdatedAt || null} note={t('gateTimes.offlineNote')} />}</div>
        </div>
        <div className={cn(CARD, 'mb-2 px-3 pb-2.5 pt-3.5 md:px-5 md:pb-3 md:pt-4.5')}>
          <GateLine
            taps={inn}
            bars={whole}
            from={span.from}
            to={span.to}
            due={due === null ? null : { ...startLine(due), after: !students && !phone }}
            ticks={ticks}
            time={time}
            label={t('gateTimes.chart', { from: time(span.from), to: time(span.to), in: n(inn.length) })}
          />
          <div className="mt-2 flex flex-wrap gap-x-4.5 gap-y-1.5 text-phone-footnote leading-4.5 text-text-secondary">
            <Key className={cn('bg-[rgb(var(--text-secondary))]', whole && 'rounded-[3px]')}>{t(whole ? 'gateTimes.key.each' : students ? 'gateTimes.key.present' : 'gateTimes.key.first')}</Key>
            {(due !== null || late.length > 0) && <Key className={whole ? 'rounded-[3px] bg-[rgb(var(--state-warning-mark))]' : 'shadow-[inset_0_0_0_2px_rgb(var(--state-warning-mark))]'}>{t(lateKey)}</Key>}
          </div>
        </div>
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22.5rem] xl:gap-6">
          {whole ? (
            <section aria-label={t('gateTimes.byClass')}>
              <div className={HEAD}>{t('gateTimes.byClass')}</div>
              <ul className={GROUP}>
                {rows.map((c) => (
                  <li key={c.key} className="flex min-h-13 items-center gap-3.5 bg-[rgb(var(--background-secondary))] px-4 py-2">
                    <b className="w-18.5 flex-none text-phone-subhead font-medium md:w-23">{classLabel(c.grade, c.section)}</b>
                    <span aria-hidden="true" className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--track))]">
                      <i className="absolute inset-y-0 left-0 rounded-full bg-[rgb(var(--text-secondary))]" style={{ width: `${(c.inn / c.total) * 100}%` }} />
                    </span>
                    <span className="w-29.5 flex-none whitespace-nowrap text-right text-sm leading-5 tabular-nums md:w-37.5">
                      {t('gateTimes.of', { in: n(c.inn), all: n(c.total) })}
                      {due !== null && <small className="block text-phone-footnote text-text-secondary">{c.late ? t('gateTimes.lateCount', { n: n(c.late) }) : t('gateTimes.noneLate')}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : phone ? (
            side
          ) : (
            tapped
          )}
          {whole ? side : phone ? tapped : side}
        </div>
      </>
    )
  }

  if (phone)
    return (
      // The shell's page is already this colour.
      <MobilePageFrame title={title} chrome="root" className="bg-transparent">
        <p className="-mt-3 -mb-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{sub}</p>
        <div data-page="people-attendance-gate" className="flex flex-col gap-4">
          {body()}
        </div>
      </MobilePageFrame>
    )

  return (
    <div data-page="people-attendance-gate" className="flex flex-col gap-4 px-8 pb-24 touch:px-6">
      {head}
      {body()}
    </div>
  )
}

function Calm({ title, children }: { title: string; children: string }) {
  return (
    <div role="status" className="max-w-140 rounded-2xl bg-[rgb(var(--background-secondary))] px-6 py-7 text-phone-subhead leading-5.5 text-text-secondary">
      <b className="mb-1 block font-semibold text-text-primary">{title}</b>
      {children}
    </div>
  )
}

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden="true" className={cn('inline-block h-3 w-3 rounded-full', className)} />
      {children}
    </span>
  )
}

function Row({ person, children }: { person: GatePerson | GateTap; children?: ReactNode }) {
  return (
    <li data-clarity-mask="true" className="flex min-h-14 items-center gap-3 px-4 py-2">
      <StaffAvatar decorative name={person.name} staffId={person.id} photoUrl={person.photoUrl} size="md" className="h-9 w-9 flex-none" />
      <span className="min-w-0 flex-1">
        <b className="block text-phone-subhead font-medium leading-5">{person.name}</b>
        <small className="block text-phone-footnote leading-4.5 text-text-secondary">{person.sub}</small>
      </span>
      {children}
    </li>
  )
}
