/**
 * A parent tells the school their child will be away and sees who answered
 * (/home?leave=). Approved leave marks no attendance: the teacher does that.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button, EmptyState, ErrorState, NoAccess, Sheet, Skeleton, cn, useConfirm } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useAskStudentLeave, useDecideStudentLeave, useStudentLeave } from '@edforge/api-client/hooks'
import type { StudentLeaveResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { loadNamespaces } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { useActiveSchool, useSettings } from '../../../lib/shell-context'
import { useParentChildren, type ChildProfile } from '../../../hooks/useParentChildren'

void loadNamespaces('messages')

const CATEGORIES = ['sick', 'family', 'travel', 'other'] as const
const MAX_DAYS = 31
const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] shadow-raised dark:shadow-none dark:border-[.5px] dark:border-[rgb(var(--separator))]'
const quiet = 'text-[rgb(var(--text-secondary))]'
const field = 'w-full rounded-[var(--radius-md)] border border-[rgb(var(--separator))] bg-transparent p-3 text-base text-[rgb(var(--text-primary))]'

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

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{kid ? t('leave.titleOf', { name: kid.firstName }) : t('leave.title')}</h1>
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

const chip = (on: boolean) => cn('min-h-11 cursor-pointer rounded-full border border-[rgb(var(--separator))] bg-transparent px-4 text-base text-[rgb(var(--text-primary))]', on && 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold')

function useDays() {
  const { i18n } = useTranslation()
  const settings = useSettings()
  const style = { language: i18n.language, timeZone: settings.timezone }
  const day = (d: string) => formatSchoolDate(d, 'weekday', style)
  return { today: schoolToday(settings.timezone), range: (from: string, to: string) => (from === to ? day(from) : `${day(from)} – ${day(to)}`), day }
}

function Leaves({ schoolId, kid, school }: { schoolId: string; kid: ChildProfile; school: string }) {
  const { t } = useTranslation('messages')
  const read = useStudentLeave(schoolId, kid.studentId, { role: 'Parent' })
  const decide = useDecideStudentLeave(schoolId, 'Parent')
  const { confirm, sheet } = useConfirm()
  const days = useDays()
  const [asking, setAsking] = useState(false)

  if (read.state === 'off') return <p className={cn('m-0', quiet)}>{t('leave.off', { school, name: kid.firstName })}</p>
  if (read.state === 'loading') return <Skeleton className="h-30" />
  if (read.state !== 'ready' || !read.data) return <ErrorState size="card" title={t('failed')} onRetry={read.refetch} />

  const items = [...read.data.items].sort((a, b) => b.fromDate.localeCompare(a.fromDate))
  const ask = (
    <Button variant={items.length ? 'plain' : 'filled'} className="self-start" onClick={() => setAsking(true)}>
      <Plus aria-hidden="true" />
      {t('leave.ask')}
    </Button>
  )
  const cancel = async (leave: StudentLeaveResponseDto) => {
    const ok = await confirm({ tier: 2, title: t('leave.cancelTitle', { name: kid.firstName }), body: t('leave.cancelBody', { days: days.range(leave.fromDate, leave.toDate) }), confirmLabel: t('leave.cancel'), cancelLabel: t('leave.keep') })
    if (ok) decide.mutate({ studentId: kid.studentId, leaveId: leave.leaveId, action: 'cancel', version: leave.version })
  }
  const section = (title: string, list: StudentLeaveResponseDto[]) =>
    list.length > 0 && (
      <section>
        <h2 className="ef-display m-0 mb-2 text-lg font-semibold">{title}</h2>
        <ul className={cn(card, 'm-0 list-none p-0')}>
          {list.map((leave) => (
            <li key={leave.leaveId} className="flex flex-col gap-1 border-t border-[rgb(var(--separator))] px-4 py-3 first:border-t-0" data-clarity-mask="true">
              <b className="font-semibold">{`${t(`leave.category.${leave.category}`)} · ${days.range(leave.fromDate, leave.toDate)}`}</b>
              <span className={cn('text-sm', quiet)}>{`${t('leave.days', { count: leave.days })} · ${t(`leave.status.${leave.status}`)}`}</span>
              {leave.decisionNote && <q className="text-sm">{leave.decisionNote}</q>}
              {(leave.status === 'pending' || leave.status === 'approved') && leave.toDate >= days.today && (
                <Button variant="danger-text" size="sm" className="-ml-3 self-start" onClick={() => void cancel(leave)}>
                  {t('leave.cancel')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <>
      {items.length === 0 ? (
        <EmptyState size="card" title={t('leave.none', { name: kid.firstName })} description={t('leave.noneBody', { name: kid.firstName })} />
      ) : (
        <>
          {section(t('leave.coming'), items.filter((l) => l.toDate >= days.today))}
          {section(t('leave.earlier'), items.filter((l) => l.toDate < days.today))}
        </>
      )}
      {decide.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.cancelFailed')}</p>}
      {ask}
      {sheet}
      <Sheet open={asking} onClose={() => setAsking(false)} title={t('leave.ask')} closeOnBack>
        {asking && <Ask schoolId={schoolId} kid={kid} onDone={() => setAsking(false)} />}
      </Sheet>
    </>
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

  const backwards = !from || !to || to < from
  const long = !backwards && span(from, to) > MAX_DAYS
  const submit = () => {
    setTried(true)
    if (backwards || long || !reason.trim()) return
    send.mutate({ fromDate: from, toDate: to, category, reason: reason.trim() }, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label={t('leave.kind')} className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === category} onClick={() => setCategory(c)} className={chip(c === category)}>
            {t(`leave.category.${c}`)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('leave.from')}
          <input type="date" value={from} min={days.today} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {t('leave.to')}
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={field} />
        </label>
      </div>
      {long && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.tooLong', { days: span(from, to), max: MAX_DAYS })}</p>}
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {t('leave.reason')}
        <textarea rows={3} maxLength={500} value={reason} data-clarity-mask="true" onChange={(e) => setReason(e.target.value)} className={cn(field, 'font-normal')} />
      </label>
      <p className={cn('m-0 text-sm', quiet)}>{t('leave.who')}</p>
      {tried && !reason.trim() && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.needReason')}</p>}
      <p className={cn('m-0 text-sm', quiet)}>{t('leave.decides', { name: kid.firstName })}</p>
      {send.isPaused && <p role="status" className={cn('m-0 text-sm', quiet)}>{t('notice.waiting')}</p>}
      {send.isError && <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('leave.notSent')}</p>}
      <Button variant="filled" size="lg" isLoading={send.isPending && !send.isPaused} disabled={send.isPaused || long || backwards} onClick={submit}>
        {send.isError ? t('tryAgain') : t('leave.send')}
      </Button>
    </div>
  )
}
