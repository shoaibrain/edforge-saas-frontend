/**
 * A new school's last days before it opens, and its first morning
 * (design shell/today/new-school): the classes as a board, first showing whose
 * homeroom teacher has signed in, then whose attendance is in. Once every class
 * is in, the ordinary Today holds.
 */
import { useEffect, type ReactNode } from 'react'
import { useRemindAttendance, useSchoolDay, useSectionsSummary, useStaffList } from '@edforge/api-client/hooks'
import { ClipboardCheck, Phone } from 'lucide-react'
import { Board, ErrorState, Hours, Lines, OverviewNeeds, OverviewPill, Strip, buttonVariants, useIsPhone, type DayClass } from '@edforge/ui'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { countdownWords, morningWords, shortDay, signedIn, weekday } from './model/first-days'
import { clock, plural } from './model/words'
import { Headline, Loading, NewSchoolPage } from './NewSchoolSetup'
import type { NewSchool } from './useNewSchool'

const listed = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join(''))
const HEADING = 'm-0 mb-3 text-lg font-semibold leading-6.5 tracking-normal'
const STRIP_HEADING = 'ef-display m-0 mb-3 text-lg font-semibold leading-6.5 tracking-[-0.01em]'

export function Countdown({ school, schoolId, today, now }: {
  school: Extract<NewSchool, { state: 'countdown' }>
  schoolId: string
  today: string
  now: string
}) {
  const phone = useIsPhone()
  const staff = useStaffList(schoolId)
  const { hasMore, loadMore, loadingMore, moreFailed } = staff
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])

  const page = (body: ReactNode) => (
    <NewSchoolPage today={today} now={now}>
      {body}
    </NewSchoolPage>
  )
  if (staff.state === 'loading' || (hasMore && !moreFailed)) return page(<Loading />)
  if (staff.state !== 'ready' || moreFailed) return page(<ErrorState title="Today couldn't load" description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again." onRetry={staff.refetch} />)

  const { total, signed, waiting } = signedIn(staff.rows, school.homerooms)
  const words = countdownWords(today, school.firstDay, school.homerooms, total, signed)
  const signedIds = new Set(signed.map((p) => p.staffId))
  const board: DayClass[] = school.homerooms.map((h) => {
    const ready = signedIds.has(h.teacherId)
    return { name: h.name, grade: h.grade, teacher: { name: h.teacher }, out: !ready, ...(!ready && { line: 'Not yet', spoken: 'not signed in' }) }
  })
  const label = 'Classes and whether their homeroom teacher has signed in'

  const away = waiting.length > 0 && (
    <section aria-labelledby="not-signed-in">
      <h2 id="not-signed-in" className={HEADING}>Not signed in yet</h2>
      <Lines
        kind="staff"
        rows={waiting.map((p) => ({
          key: p.staffId,
          person: { name: p.name, personId: p.staffId },
          name: p.name,
          line: p.line,
          after: p.phone && (
            <a href={`tel:${p.phone}`} aria-label={`Call ${p.name}`} className={`${buttonVariants({ variant: 'gray' })} gap-2 no-underline [&_svg]:size-5`}>
              <Phone aria-hidden="true" strokeWidth={1.75} />
              Call
            </a>
          ),
        }))}
      />
    </section>
  )

  return page(
    <div className="flex flex-col gap-9">
      <section aria-labelledby="countdown">
        <Headline id="countdown" title={words.headline} line={words.line} />
        {phone && away ? <div className="mt-5">{away}</div> : null}
        {board.length > 0 && (
          <div className="mt-4">
            {phone ? (
              <>
                <h2 className={STRIP_HEADING}>Homerooms</h2>
                <Strip classes={board} label={label} />
              </>
            ) : (
              <Board classes={board} label={label} />
            )}
          </div>
        )}
      </section>
      <div className="grid items-start gap-16 xl:grid-cols-2">
        {phone ? null : away}
        <Hours
          id="until-then"
          title="Until then"
          rows={[{
            time: shortDay(school.firstDay),
            what: 'First attendance',
            where: [`${weekday(school.firstDay)}${school.firstBell ? `, ${clock(school.firstBell)}` : ''}`, plural(school.students, 'student')].join('. '),
          }]}
        />
      </div>
    </div>,
  )
}

export function FirstMorning({ schoolId, today, now, children }: { schoolId: string; today: string; now: string; children: ReactNode }) {
  const phone = useIsPhone()
  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const day = useSchoolDay(schoolId, yearId, today, { canRead: !!yearId })
  const classes = useSectionsSummary(schoolId, { date: today }, { canRead: true })
  const bell = useClassPeriods(schoolId)
  const remind = useRemindAttendance(schoolId)

  if (year.isLoading || day.state === 'loading' || classes.state === 'loading') {
    return (
      <NewSchoolPage today={today} now={now}>
        <Loading />
      </NewSchoolPage>
    )
  }
  const sections = day.data?.sectionCompletion
  // With attendance unread or nothing to count, the ordinary Today says what it can.
  if (!sections || sections.unavailable || !classes.data || day.data?.isInstructionalDay === false) return children
  const registers = sections.sections.filter((s) => s.keepsDailyRegister)
  const byId = new Map(classes.data.items.map((c) => [c.sectionId, c]))
  const words = morningWords(registers)
  if (!registers.length || !words.waiting.length) return children

  const board: DayClass[] = registers.flatMap((r) => {
    const c = byId.get(r.sectionId)
    if (!c) return []
    const waiting = words.waiting.includes(r.sectionId)
    const name = (c.sectionName ?? '').replace(/^Grade (?=\d)/, '').replace(/^Kindergarten/, 'K')
    return [{ name, grade: c.gradeLevel ?? '', teacher: { name: c.primaryTeacherName ?? '' }, out: waiting, line: waiting ? 'Waiting' : 'In', spoken: waiting ? 'waiting' : 'attendance in' }]
  })
  const firstLesson = [...(bell.data?.items ?? [])].filter((p) => p.isAcademic).sort((a, b) => a.startTime.localeCompare(b.startTime))[0]
  const overdue = !!firstLesson && now > firstLesson.endTime
  const lateNames = board.filter((b) => b.out).map((b) => b.name)
  const teachers = new Set(words.waiting.map((id) => byId.get(id)?.primaryTeacherId).filter(Boolean)).size
  const label = 'Classes and whether their attendance is in'

  const remindLabel = teachers ? `Remind ${plural(teachers, 'teacher')}` : 'Send a reminder'
  const send = () => {
    if (!remind.isPending && !remind.isSuccess) remind.mutate({ date: today, sectionIds: words.waiting })
  }
  const due = overdue && (
    <OverviewNeeds
      title="Needs you"
      rows={[{
        key: 'attendance',
        tile: (
          <span className="grid size-9 place-items-center rounded-[10px] bg-area-academics-soft text-area-academics-ink">
            <ClipboardCheck strokeWidth={1.75} />
          </span>
        ),
        title: `${listed(lateNames)} ${lateNames.length === 1 ? "hasn't" : "haven't"} taken attendance`,
        sub: remind.isError ? <span role="alert">The reminder didn't send. Try again.</span> : `The first period ended at ${clock(firstLesson.endTime)}`,
        action: remind.isSuccess ? <span role="status" className="text-sm font-semibold">Reminder sent</span> : <OverviewPill onSelect={send}>{remindLabel}</OverviewPill>,
        open: remind.isSuccess ? undefined : { href: '#needs', label: remindLabel, onSelect: send },
      }]}
    />
  )

  return (
    <NewSchoolPage today={today} now={now}>
      <div className="flex flex-col gap-9">
        <section aria-labelledby="first-morning">
          <Headline id="first-morning" title={words.headline} line={words.line} />
          {phone && due ? <div className="mt-5">{due}</div> : null}
          <div className="mt-4">
            {phone ? (
              <>
                <h2 className={STRIP_HEADING}>Homerooms</h2>
                <Strip classes={board} label={label} />
              </>
            ) : (
              <Board classes={board} label={label} fill />
            )}
          </div>
        </section>
        {phone ? null : due}
      </div>
    </NewSchoolPage>
  )
}
