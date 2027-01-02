/**
 * The organization admin's page across two to ten schools (design shell/schools/all-schools): one
 * sentence about the group, the school that needs them first and why, the leave waiting at each
 * school, then every school on one row. Each school's figures are the reads its own Today makes.
 *
 * A school still being set up keeps its row, says so, and stays out of the group's figures. Adding
 * and managing schools are the school switcher's.
 */
import { useMemo, useRef, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarX } from 'lucide-react'
import { useCanAccess } from '@edforge/abac'
import { useFramePage } from '@edforge/config/dock-place'
import { buttonVariants, ErrorState, OfflineBanner, OverviewNeeds, OverviewPill, OverviewSection, Skeleton, SkeletonRows, SkeletonStatus, MobilePageFrame, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits, schoolToday } from '@edforge/date-utils'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { useSchoolPulses } from '../../../hooks/useSchoolPulses'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { useSettings } from '../../../lib/shell-context'
import { clock } from '../today/model/words'
import { useWholeMoney } from '../../../components/home/phone/hooks'
import { Monogram } from '../../../components/layout/SchoolSwitcher'
import { logoOf } from '../../../lib/school-logo'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useTermName } from '../today/useTermName'
import { useSchoolClock } from '../today/useSchoolClock'
import { byNeed, calledBy, classNames, furthestBehind, groupFigures, openClasses, periodNearlyOver, unread } from './model'
import { useGroupWaiting } from './useGroupWaiting'

const LEAD_HEADING =
  /* allow-arbitrary-spacing: the lead heading is 28px over 34px at weight 650 (.as-lead h2) */
  'ef-display m-0 mb-1.5 text-[28px] font-[650] leading-[34px] tracking-[-0.01em] phone:text-2xl phone:leading-7.5'

/** The drawing's one row of leave. */
const LEAVE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-people-soft text-area-people-ink"><CalendarX aria-hidden="true" /></span>
const SCHOOL_TILE = 'h-9 w-9 rounded-[10px] border-0 bg-transparent leading-5.5'

export function AllSchools() {
  const { t, i18n } = useTranslation('dashboard')
  const phone = useIsPhone()
  useFramePage()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const money = useWholeMoney()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = useSchoolClock(settings.timezone)
  const { schools, activeSchoolId, isLoading, choose } = useSchoolChoices()
  const canSeeMoney = useCanAccess('billing')
  const ids = useMemo(() => schools.map((s) => s.id), [schools])
  const seen = useMemo(() => new Set(ids), [ids])
  const pulses = useSchoolPulses(ids, seen, canSeeMoney)
  const waiting = useGroupWaiting(ids, today, settings.timezone)
  const term = useTermName(activeSchoolId ?? ids[0] ?? '', today, { canRead: ids.length > 0 })
  const num = (n: number) => localDigits(n.toLocaleString('en-US'), i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`allSchools.${key}`, o)
  const counted = (key: string, n: number, o?: Record<string, unknown>) => k(key, { count: n, n: num(n), ...o })

  const short = new Map(schools.map((s) => [s.id, calledBy(s.name)]))
  const rows = byNeed(schools.map((s) => ({ id: s.id, name: s.name, school: s, pulse: pulses[s.id] })))
  const settled = !isLoading && rows.every((r) => r.pulse?.settled && r.pulse.moneyState !== 'loading' && waiting[r.id]?.state !== 'loading')
  const settingUp = (r: (typeof rows)[number]) => r.school.status === 'setup'
  const running = rows.filter((r) => !settingUp(r))
  const { students, money: fees } = running.length > 0 ? groupFigures(running) : { students: null, money: null }
  const first = settled ? running.find((r) => openClasses(r.pulse) > 0) : undefined
  const periods = useClassPeriods(first?.id ?? '', !!first).data?.items

  const leave = settled
    ? running.flatMap((r) => {
        const w = waiting[r.id]
        return w?.state === 'ready' && w.staff + w.students > 0 ? [{ ...r, waiting: w, asked: w.staff + w.students }] : []
      })
    : []
  const failed = settled ? running.filter((r) => unread(r.pulse) || waiting[r.id]?.state === 'failed') : []
  // "Nothing waits" only once every school has answered for its classes and its inbox.
  const clear = settled && running.length > 0 && !first && failed.length === 0
    && running.every((r) => r.pulse?.today.status === 'ready' && r.pulse.today.total > 0 && waiting[r.id]?.state === 'ready' && (waiting[r.id] as { total: number }).total === 0)

  // The time the figures are from: the last moment they were drawn while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | undefined>(undefined)
  if (online && settled) readAt.current = now

  const open = (schoolId: string, to: '/home' | '/academics/attendance', hash?: string) => {
    choose(schoolId)
    void navigate({ to: to as never, hash })
  }
  // Links, so each opens its address with the school switched first.
  const go = (schoolId: string, to: '/home' | '/academics/attendance') => ({
    href: to,
    onClick: (e: MouseEvent) => {
      e.preventDefault()
      open(schoolId, to)
    },
  })
  const retry = () => void queries.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' })

  const lead = (): ReactNode => {
    if (!first) return null
    const name = short.get(first.id) ?? first.name
    const count = openClasses(first.pulse)
    const rooms = first.pulse!.notMarked
    const named = count <= 3 && rooms.length === count && rooms.every(Boolean)
    const town = first.school.address?.city
    const period = periodNearlyOver(periods ?? [], now)
    const who = named ? classNames(rooms, i18n.language) : ''
    const said = named
      ? counted(town ? 'notTakenNamedIn' : 'notTakenNamed', count, { names: who, town })
      : counted('notTaken', count)
    return (
      <section aria-labelledby="needs-first" className="mb-7.5 mt-1.5 max-w-3xl">
        <h2 id="needs-first" className={LEAD_HEADING}>{k('first', { school: name })}</h2>
        <p className="m-0 mb-4 text-phone-subhead leading-5.5 text-text-secondary">
          {[
            period ? `${said}${k('andPeriod', { period })}.` : `${said}.`,
            furthestBehind(first, running) ? k('behind', { school: name, rate: num(Math.round(first.pulse!.money!.rate!)) }) : '',
          ].filter(Boolean).join(' ')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <a className={buttonVariants({ variant: 'filled' })} {...go(first.id, '/academics/attendance')}>{counted('see', count, { school: name })}</a>
          <a className={buttonVariants({ variant: 'plain' })} {...go(first.id, '/home')}>{k('openToday', { school: name })}</a>
        </div>
      </section>
    )
  }

  const page = (
    <div data-page="all-schools">
      <PageTitle title={k('title')} line={<>{longDay(today)}{term && <span className="text-text-tertiary"> · {term}</span>}</>} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner message={readAt.current ? k('offline', { time: clock(readAt.current) }) : undefined} className="mb-5" />
      </div>

      {!settled ? (
        <SkeletonStatus>
          <Skeleton className="mb-5.5 h-4.5 w-3/5" />
          <Skeleton className="mb-2.5 h-7.5 w-1/3" />
          <Skeleton className="mb-7.5 h-4 w-2/3" />
          <SkeletonRows rows={schools.length || 3} />
        </SkeletonStatus>
      ) : (
        <>
          {(students || fees) && (
            <p className="m-0 mb-5.5 text-phone-subhead leading-5.5 tabular-nums text-text-secondary">
              {students && <><b className="font-semibold text-text-primary">{k('inOf', { in: num(students.in), all: num(students.enrolled) })}</b> {counted('across', running.length)}</>}
              {students && fees && ' · '}
              {fees && <><b className="font-semibold text-text-primary">{money(fees.collected)}</b> {k('collected', { billed: money(fees.billed), rate: num(Math.round((fees.collected / fees.billed) * 100)) })}</>}
            </p>
          )}

          {lead()}
          {clear && (
            <section aria-labelledby="needs-first" className="mb-7.5 mt-1.5 max-w-3xl">
              <h2 id="needs-first" className={LEAD_HEADING}>{k('none')}</h2>
              <p className="m-0 text-phone-subhead leading-5.5 text-text-secondary">{counted('allTaken', running.length)}</p>
            </section>
          )}

          <OverviewNeeds
            title={first ? k('alsoWaiting') : k('needsYou')}
            rows={leave.map((r) => {
              const review = k('review', { n: num(r.asked), school: short.get(r.id) ?? r.name })
              const who = r.waiting.staff && r.waiting.students
                ? k('staffAndStudents', { staff: num(r.waiting.staff), students: counted('students', r.waiting.students) })
                : r.waiting.staff ? k('staffOnly', { n: num(r.waiting.staff) }) : counted('students', r.waiting.students)
              return {
                key: r.id,
                // Several schools waiting: each row's mark is its school's, since one icon would not tell them apart (I-10).
                tile: leave.length > 1 ? <Monogram name={r.name} logoUrl={logoOf(r.school)} className={SCHOOL_TILE} /> : LEAVE_TILE,
                title: counted('leaveWaiting', r.asked),
                sub: [r.name, who, r.waiting.oldestDays > 0 ? counted('oldest', r.waiting.oldestDays) : ''].filter(Boolean).join(' · '),
                action: <OverviewPill href="/home#decisions" onSelect={() => open(r.id, '/home', 'decisions')}>{review}</OverviewPill>,
                open: { href: '/home#decisions', label: review, onSelect: () => open(r.id, '/home', 'decisions') },
              }
            })}
          />

          <OverviewSection
            title={k('schools')}
            // The schools that didn't answer are said above the list (kit blockError).
            className={failed.length > 0 ? '[&>div:nth-child(2)]:order-2' : undefined}
            rows={rows.map((r) => {
              const rate = r.pulse?.today.status === 'ready' ? r.pulse.today.rate : null
              const paid = r.pulse?.money?.rate
              const notTaken = openClasses(r.pulse)
              const w = waiting[r.id]
              const asked = w?.state === 'ready' ? w.staff + w.students : 0
              const lost = !settingUp(r) && unread(r.pulse)
              const marked = r.pulse?.today.status === 'ready' && r.pulse.today.total > 0
              const note = settingUp(r) ? k('settingUp')
                : notTaken > 0 ? counted('notMarked', notTaken)
                  : asked > 0 ? counted('leaveRequests', asked)
                    : marked && w?.state === 'ready' && w.total === 0 ? k('nothingWaiting') : ''
              const strong = r.id === rows[0]?.id
              const figure = (value: number | null | undefined, label: string) => (
                <span className="w-16 flex-none text-right">
                  <span className={strong ? 'block text-base font-bold leading-5 tabular-nums text-text-primary' : 'block text-base font-medium leading-5 tabular-nums text-text-secondary'}>{value == null ? '–' : `${num(Math.round(value))}%`}</span>
                  <span className="block text-xs font-normal leading-4 text-text-secondary">{label}</span>
                </span>
              )
              return {
                key: r.id,
                lead: <Monogram name={r.name} logoUrl={logoOf(r.school)} className={SCHOOL_TILE} />,
                title: r.name,
                sub: [
                  r.school.address?.city,
                  lost ? k('didNotLoad') : r.pulse?.studentsInYear != null ? counted('students', r.pulse.studentsInYear) : '',
                ].filter(Boolean).join(' · '),
                value: lost || (phone && !settingUp(r)) ? undefined : phone ? k('settingUp') : (
                  // min-h-12: the drawing's 64px school row (.lr.sch).
                  <span className="flex min-h-12 items-center gap-3.5">
                    <span className="flex gap-5.5">
                      {figure(rate, k('inToday'))}
                      {canSeeMoney && figure(paid, k('paid'))}
                    </span>
                    <span className="w-42.5 flex-none text-right text-phone-footnote leading-5.5 text-text-secondary">{note}</span>
                  </span>
                ),
                href: '/home',
                onSelect: () => open(r.id, '/home'),
              }
            })}
          >
            {failed.length > 0 && (
              <div className="order-1 flex flex-col gap-2">
                {failed.map((r) => <ErrorState key={r.id} size="inline" title={k('blockFailed', { school: r.name })} onRetry={retry} />)}
              </div>
            )}
          </OverviewSection>
        </>
      )}
    </div>
  )
  // A phone's title is the top bar's, a tab root with no way back.
  return phone ? <MobilePageFrame chrome="root" title={k('title')} className="bg-transparent!"><div className="-mx-4 -mt-3">{page}</div></MobilePageFrame> : page
}
