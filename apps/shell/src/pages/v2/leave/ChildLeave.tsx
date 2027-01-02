/**
 * A parent tells the school their child will be away and sees who answered
 * (/home?leave=). Approved leave marks no attendance: the teacher does that.
 */
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { Check, Hourglass, Info, Plus, X } from 'lucide-react'
import { Button, Drawer, DrawerFooter, EmptyState, ErrorState, NoAccess, Skeleton, StatusWord, cn, useConfirm, type StatusWordTone } from '@edforge/ui'
import { Textarea } from '@edforge/ui/forms'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useAskStudentLeave, useDecideStudentLeave, useStudentLeave } from '@edforge/api-client/hooks'
import type { StudentLeaveResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { formatGradeLabel } from '@edforge/types'
import { isRefusal, readApiError, readDomainCode } from '@edforge/api-client/errors'
import { loadNamespaces } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { useActiveSchool, useSettings } from '../../../lib/shell-context'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'
import { PortalAccessError } from '../../portal-shared/PortalAccessError'
import { useTerms } from '../today/useTermName'
import { LeaveCalendar, useSchoolDays } from './LeaveCalendar'

void loadNamespaces('messages')

const CATEGORIES = ['sick', 'family', 'travel', 'other'] as const
const MAX_DAYS = 31
const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised dark:shadow-none dark:border-[.5px] dark:border-[rgb(var(--separator))]'
const quiet = 'text-[rgb(var(--text-secondary))]'
const STATUS: Record<StudentLeaveResponseDto['status'], { tone: StatusWordTone; icon: typeof Check }> = {
  pending: { tone: 'warning', icon: Hourglass },
  approved: { tone: 'success', icon: Check },
  rejected: { tone: 'neutral', icon: X },
  cancelled: { tone: 'neutral', icon: X },
}

/** Refusals that sending again cannot change, each said in its own words. */
const FINAL: Record<string, string> = {
  LEAVE_REQUEST_NOT_ALLOWED: 'leave.cannotAsk',
  LEAVE_CANCEL_NOT_ALLOWED: 'leave.cannotCancel',
  LEAVE_OVERLAPS: 'leave.overlaps',
  LEAVE_DATES_OUT_OF_RANGE: 'leave.outOfRange',
  LEAVE_ALREADY_TAKEN: 'leave.alreadyOver',
}
const whyNot = (error: unknown) => FINAL[readDomainCode(error) ?? '']

/** The write skips the app-wide refusal notice, so a refusal the page has no words for raises it here. */
function useUnworded(error: unknown) {
  const unworded = !!error && isRefusal(error) && !whyNot(error)
  useEffect(() => {
    if (unworded) toast.error('Access Denied', { description: readApiError(error).message })
  }, [unworded, error])
  return unworded
}

const span = (from: string, to: string) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1

export default function ChildLeave({ childId, onChild }: { childId: string | undefined; onChild: (id: string) => void }) {
  const { t } = useTranslation('messages')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const family = useParentChildren()
  const school = useActiveSchool().activeSchool
  useFramePage({ wide: false })
  useDockPlace({ shape: 'list', kind: 'StudentLeave', places: false, back: { label: t('today'), href: '/home' } })

  if (!schoolId || (!family.isLoading && !family.isParent)) return <NoAccess page={t('leave.title')} />
  const kid = family.children.find((k) => k.studentId === childId) ?? family.children[0]

  if (!family.isLoading && family.error) return <PortalAccessError error={family.error} portal="parent" onRetry={family.refetch} />
  if (!family.isLoading && !kid) return <ErrorState size="page" title={t('noChildren')} />
  const grade = kid?.gradeLevel && (/^\d+$/.test(kid.gradeLevel) ? t('leave.grade', { grade: kid.gradeLevel }) : formatGradeLabel(kid.gradeLevel))
  const section = typeof kid?.section === 'string' ? kid.section : ''

  // Every line here can carry a child's name, so the page is masked for session replay whole.
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3" data-clarity-mask="true">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{kid ? t('leave.titleOf', { name: kid.firstName }) : t('leave.title')}</h1>
      {grade && <p className={cn('m-0 -mt-2 text-base', quiet)}>{section ? `${grade} ${section}` : grade}</p>}
      {family.children.length > 1 && (
        <div role="radiogroup" aria-label={t('aboutWhich')} className="flex flex-wrap gap-2">
          {family.children.map((k) => (
            <button key={k.studentId} type="button" role="radio" aria-checked={k.studentId === kid?.studentId} data-clarity-mask="true" onClick={() => onChild(k.studentId)} className={chip(k.studentId === kid?.studentId)}>
              {k.firstName}
            </button>
          ))}
        </div>
      )}
      {family.isLoading || !kid ? <Skeleton className="h-30" /> : <Leaves key={kid.studentId} schoolId={schoolId} kid={kid} school={school?.name ?? t('theSchool')} />}
    </div>
  )
}

const chip = (on: boolean) => cn('min-h-11 cursor-pointer rounded-full border-0 bg-[rgb(var(--background-tertiary))] px-4 text-base text-[rgb(var(--text-primary))]', on && 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')

function useDays() {
  const { i18n } = useTranslation()
  const settings = useSettings()
  const style = { language: i18n.language, timeZone: settings.timezone }
  const day = (d: string) => `${formatSchoolDate(d, 'weekday', style).split(',')[0]}, ${formatSchoolDate(d, 'monthDay', style)}`
  const { t } = useTranslation('messages')
  return { today: schoolToday(settings.timezone), range: (from: string, to: string) => (from === to ? day(from) : t('leave.range', { from: day(from), to: day(to) })), day }
}

function Badge({ status }: { status: StudentLeaveResponseDto['status'] }) {
  const { t } = useTranslation('messages')
  const { tone, icon: Icon } = STATUS[status]
  return <StatusWord tone={tone} label={t(`leave.status.${status}`)} glyph={<Icon aria-hidden="true" />} className="flex-none" />
}

const open = (leave: StudentLeaveResponseDto, today: string) => (leave.status === 'pending' || leave.status === 'approved') && leave.toDate >= today

function Leaves({ schoolId, kid, school }: { schoolId: string; kid: ChildProfile; school: string }) {
  const { t } = useTranslation('messages')
  const read = useStudentLeave(schoolId, kid.studentId, { role: 'Parent' })
  const days = useDays()
  const terms = useTerms(schoolId)
  const [sheetFor, setSheetFor] = useState<'ask' | string | null>(null)

  if (read.state === 'off') return <p className={cn('m-0', quiet)}>{t('leave.off', { school, name: kid.firstName })}</p>
  if (read.state === 'loading') return <Skeleton className="h-30" />
  if (read.state !== 'ready' || !read.data) return <ErrorState size="card" title={t('failed')} onRetry={read.refetch} />

  const items = [...read.data.items].sort((a, b) => b.fromDate.localeCompare(a.fromDate))
  const term = terms.data?.find((x) => x.startDate <= days.today && days.today <= x.endDate)
  // Only leave that is over: one still running has not used all its days yet.
  const away = term ? items.filter((l) => l.status === 'approved' && l.fromDate >= term.startDate && l.toDate < days.today).reduce((sum, l) => sum + l.days, 0) : 0
  const opened = items.find((l) => l.leaveId === sheetFor)
  const ask = (
    <Button variant={items.length ? 'plain' : 'filled'} className="self-start" onClick={() => setSheetFor('ask')}>
      <Plus aria-hidden="true" />
      {t('leave.ask')}
    </Button>
  )
  const section = (title: string, list: StudentLeaveResponseDto[]) =>
    list.length > 0 && (
      <section>
        <h2 className="ef-display m-0 mb-2 text-lg font-semibold">{title}</h2>
        <ul className={cn(card, 'm-0 list-none overflow-hidden p-0')}>
          {list.map((leave) => (
            <li key={leave.leaveId} className="border-t border-[rgb(var(--separator))] first:border-t-0">
              <button type="button" className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3 text-left text-[rgb(var(--text-primary))]" data-clarity-mask="true" onClick={() => setSheetFor(leave.leaveId)}>
                <span className="min-w-0 flex-1">
                  <b className="block font-semibold">{`${t(`leave.category.${leave.category}`)} · ${days.range(leave.fromDate, leave.toDate)}`}</b>
                  <span className={cn('block text-sm', quiet)}>{t('leave.days', { count: leave.days })}</span>
                </span>
                <Badge status={leave.status} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <>
      {away > 0 && <p className={cn('m-0 text-base', quiet)}>{t('leave.away', { count: away })}</p>}
      {items.length === 0 ? (
        <EmptyState size="card" title={t('leave.none', { name: kid.firstName })} description={t('leave.noneBody', { name: kid.firstName })} />
      ) : (
        <>
          {section(t('leave.coming'), items.filter((l) => l.toDate >= days.today))}
          {section(t('leave.earlier'), items.filter((l) => l.toDate < days.today))}
        </>
      )}
      {ask}
      <Drawer open={sheetFor === 'ask'} onClose={() => setSheetFor(null)} title={t('leave.ask')}>
        {sheetFor === 'ask' && (
          <div data-clarity-mask="true">
            <Ask schoolId={schoolId} kid={kid} onDone={() => setSheetFor(null)} />
          </div>
        )}
      </Drawer>
      <Drawer open={!!opened} onClose={() => setSheetFor(null)} title={<span data-clarity-mask="true">{t('leave.titleOf', { name: kid.firstName })}</span>}>
        {opened && <Opened schoolId={schoolId} kid={kid} leave={opened} />}
      </Drawer>
    </>
  )
}

/** One leave: its days on the calendar, what the school said, and cancelling what is still ahead. */
function Opened({ schoolId, kid, leave }: { schoolId: string; kid: ChildProfile; leave: StudentLeaveResponseDto }) {
  const { t } = useTranslation('messages')
  const days = useDays()
  const decide = useDecideStudentLeave(schoolId, 'Parent')
  const { confirm, sheet } = useConfirm()
  const unworded = useUnworded(decide.error)
  const refused = decide.isError ? (unworded ? 'leave.cannotCancel' : whyNot(decide.error)) : undefined
  const cancel = async () => {
    const ok = await confirm({ tier: 2, title: t('leave.cancelTitle'), body: t('leave.cancelBody', { days: days.range(leave.fromDate, leave.toDate) }), confirmLabel: t('leave.cancel'), cancelLabel: t('leave.keep') })
    if (ok) decide.mutate({ studentId: kid.studentId, leaveId: leave.leaveId, action: 'cancel', version: leave.version })
  }
  return (
    <div className="flex flex-col gap-3" data-clarity-mask="true">
      <span className="self-start">
        <Badge status={leave.status} />
      </span>
      <p className="m-0 text-base font-semibold">{`${t(`leave.category.${leave.category}`)} · ${t('leave.days', { count: leave.days })}`}</p>
      <p className="m-0 text-base">{days.range(leave.fromDate, leave.toDate)}</p>
      <LeaveCalendar schoolId={schoolId} from={leave.fromDate} to={leave.toDate} today={days.today} />
      {leave.decisionNote && <blockquote className="m-0 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-base">{leave.decisionNote}</blockquote>}
      {leave.status === 'approved' && (
        <p className={cn('m-0 flex gap-2 text-sm', quiet)}>
          <Info aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
          {t('leave.honest', { name: kid.firstName })}
        </p>
      )}
      {leave.reason && (
        <>
          <h3 className="m-0 text-sm font-semibold">{t('leave.yourReason')}</h3>
          <p className={cn('m-0 text-base', quiet)}>{leave.reason}</p>
        </>
      )}
      {decide.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t(refused ?? 'leave.cancelFailed', { name: kid.firstName })}</p>}
      {open(leave, days.today) && !refused && (
        <Button variant="danger-text" onClick={() => void cancel()}>
          {t('leave.cancel')}
        </Button>
      )}
      {sheet}
    </div>
  )
}

function Ask({ schoolId, kid, onDone }: { schoolId: string; kid: ChildProfile; onDone: () => void }) {
  const { t } = useTranslation('messages')
  const days = useDays()
  const send = useAskStudentLeave(schoolId, kid.studentId, 'Parent')
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('sick')
  const [from, setFrom] = useState(days.today)
  const [to, setTo] = useState(days.today)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)

  const long = span(from, to) > MAX_DAYS
  const count = useSchoolDays(schoolId, from, to).count
  const refused = send.isError ? whyNot(send.error) : undefined
  /** Other days can cure these two, so choosing them clears the answer. */
  const otherDays = refused === 'leave.overlaps' || refused === 'leave.outOfRange'
  const unworded = useUnworded(send.error)
  const shut = !!refused || unworded
  /** One tap chooses the first day; a second, later one ends the run. */
  const [ending, setEnding] = useState(false)
  const pick = (day: string) => {
    if (otherDays) send.reset()
    if (ending && day > from) setTo(day)
    else {
      setFrom(day)
      setTo(day)
    }
    setEnding(!(ending && day > from))
  }
  const submit = () => {
    setTried(true)
    if (long || !reason.trim()) return
    send.mutate({ fromDate: from, toDate: to, category, reason: reason.trim() }, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
      <p className="m-0 mb-1 text-sm font-semibold">{t('leave.kind')}</p>
      <div role="radiogroup" aria-label={t('leave.kind')} className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === category} onClick={() => setCategory(c)} className={chip(c === category)}>
            {t(`leave.category.${c}`)}
          </button>
        ))}
      </div>
      </div>
      <div>
        <p className="m-0 mb-1 text-sm font-semibold">{t('leave.which')}</p>
        <p className="m-0 text-base font-semibold">{days.range(from, to)}</p>
        <LeaveCalendar schoolId={schoolId} from={from} to={to} today={days.today} onPick={pick} />
        {count !== null && (
          <p className={cn('m-0 text-sm', quiet)}>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{`${t('leave.days', { count })}.`}</b>
            {count < span(from, to) && ` ${t('leave.closedNotCounted')}`}
          </p>
        )}
        {long && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.tooLong', { days: span(from, to), max: MAX_DAYS })}</p>}
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t('leave.reason')}
        <Textarea rows={3} maxLength={500} value={reason} data-clarity-mask="true" onChange={(e) => setReason(e.target.value)} className="font-normal" />
      </label>
      <p className={cn('-mt-3 mb-0 text-sm', quiet)}>{t('leave.who')}</p>
      <DrawerFooter>
        <div className="flex w-full flex-col gap-2">
          <p className={cn('m-0 text-sm', quiet)}>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leave.decides', { name: kid.firstName })}</b> {t('leave.answerHere')}
          </p>
          <p className={cn('m-0 text-sm', quiet)}>{t('leave.ifApproved', { name: kid.firstName })}</p>
          {tried && !reason.trim() && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.needReason')}</p>}
          {send.isPaused && <p role="status" className={cn('m-0 text-sm', quiet)}>{t('notice.waiting')}</p>}
          {send.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{refused ? t(refused, { name: kid.firstName }) : t('leave.notSent')}</p>}
          <Button variant="filled" size="lg" className="w-full" isLoading={send.isPending && !send.isPaused} disabled={send.isPaused || long || shut} onClick={submit}>
            {send.isError && !shut ? t('tryAgain') : count ? t('leave.askDays', { count }) : t('leave.send')}
          </Button>
        </div>
      </DrawerFooter>
    </div>
  )
}
