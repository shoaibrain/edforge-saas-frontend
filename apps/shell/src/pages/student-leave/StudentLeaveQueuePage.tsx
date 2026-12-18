/**
 * The school's student-leave queue (gap 3, route /academics/leave): waiting
 * asks first, decided ones after; a row opens the decision sheet. A teacher
 * sees only their own students (the server scopes it) and decides the class
 * they lead; leaders decide any. Gated on acadStudentLeave; a decision made
 * offline waits on this device and sends itself.
 */
import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, localDigits } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { decideStudentLeave, listLeaveQueue, studentLeaveKeys, type StudentLeave } from '@edforge/api-client/school-life'
import { useQuery } from '@tanstack/react-query'
import { Avatar, Button, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, ListRow, MobilePageFrame, StatusWord, useHigToast, useOnlineStatus } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useChangeStudentLeave } from '../../hooks/useStudentLeave'
import { leaveSpan } from '../parent-portal/leave/leave-days'
import { shortDay } from '../parent-portal/leave/leave-words'
import { useLeaveCalendar } from '../parent-portal/leave/useLeaveCalendar'
import { LeaveDecisionSheet } from './LeaveDecisionSheet'
import { splitQueue } from './queue-model'
import { classOf, useStudentNames } from './useStudentNames'

const LEAVE_DECIDE_KIND = 'student-leave.decide'

interface QueuedDecision {
  schoolId: string
  studentId: string
  leaveId: string
  version: number
  action: 'approve' | 'reject'
  note?: string
}

function useDecisionQueue() {
  useEffect(
    () =>
      registerSaveHandler<QueuedDecision, unknown>(LEAVE_DECIDE_KIND, {
        send: ({ schoolId, studentId, leaveId, version, action, note }) =>
          decideStudentLeave(schoolId, studentId, leaveId, { action, version, ...(note ? { note } : {}) }, 'Staff'),
      }),
    [],
  )
}

export default function StudentLeaveQueuePage() {
  const { t, i18n } = useTranslation('academics')
  const language = i18n.language
  const toast = useHigToast()
  const online = useOnlineStatus()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadStudentLeave')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { today, bs, schoolDays, closed } = useLeaveCalendar(schoolId, on)
  const [openId, setOpenId] = useState<string | null>(null)
  const change = useChangeStudentLeave(schoolId, 'Staff')
  useDecisionQueue()

  const range = { schoolId, from: addIsoDays(today, -31), to: addIsoDays(today, 120) }
  const list = useQuery({
    queryKey: studentLeaveKeys.queue(range),
    queryFn: () => listLeaveQueue(range),
    enabled: on && !!schoolId,
    staleTime: 30_000,
  })
  const items = list.data?.items ?? []
  const names = useStudentNames(schoolId, items.map((l) => l.studentId))
  const { waiting, decided } = splitQueue(items)
  const opened = items.find((l) => l.leaveId === openId) ?? null
  const n = (v: number) => localDigits(String(v), language)
  const grade = t('leaveQueue.grade')
  const nameOf = (l: StudentLeave) => {
    const s = names.get(l.studentId)
    return s ? `${s.firstName} ${s.lastName}` : ''
  }

  const decide = async (leave: StudentLeave, body: { action: 'approve' | 'reject'; note?: string }) => {
    await change.mutateAsync({ leave, body: { ...body, version: leave.version } })
    setOpenId(null)
    toast({ message: body.action === 'approve' ? t('leaveQueue.approved', { name: nameOf(leave) }) : t('leaveQueue.rejected', { name: nameOf(leave) }) })
  }
  const queue = (leave: StudentLeave, body: { action: 'approve' | 'reject'; note?: string }) => {
    enqueueSave<QueuedDecision>({ kind: LEAVE_DECIDE_KIND, payload: { schoolId, studentId: leave.studentId, leaveId: leave.leaveId, version: leave.version, ...body }, subject: { leaveId: leave.leaveId }, label: nameOf(leave) })
    setOpenId(null)
    toast({ message: t('leaveQueue.queued') })
  }

  const row = (l: StudentLeave) => {
    const s = names.get(l.studentId)
    const count = leaveSpan(l.fromDate, l.toDate, schoolDays, closed).schoolDays
    const span = l.fromDate === l.toDate ? shortDay(l.fromDate, language) : t('leaveQueue.range', { from: shortDay(l.fromDate, language), to: shortDay(l.toDate, language) })
    const word = l.status === 'approved' ? { tone: 'success' as const, label: t('leaveQueue.status.approved') } : l.status === 'rejected' ? { tone: 'neutral' as const, label: t('leaveQueue.status.rejected') } : { tone: 'warning' as const, label: t('leaveQueue.status.pending') }
    return (
      <ListRow
        key={l.leaveId}
        title={s ? `${s.firstName} ${s.lastName}` : t('leaveQueue.loadingName')}
        subtitle={[classOf(s, grade), `${t(`leaveQueue.kinds.${l.category}`)} · ${span} · ${t('leaveQueue.days', { count, n: n(count) })}`].filter(Boolean).join(' · ')}
        leading={<Avatar name={s ? `${s.firstName} ${s.lastName}` : ''} personId={l.studentId} personKind="student" size="md" decorative />}
        badge={<StatusWord tone={word.tone} label={word.label} />}
        onPress={() => setOpenId(l.leaveId)}
      />
    )
  }

  const title = t('leaveQueue.pageTitle')
  let body: React.ReactNode
  if (switches.status === 'loading' || (on && list.isLoading)) body = <GroupedListSkeleton rows={4} label={title} />
  else if (!on) body = <p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('leaveQueue.off')}</p>
  else if (list.isError) body = <ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void list.refetch()}>{t('leaveQueue.tryAgain')}</Button>} />
  else if (!items.length) body = <EmptyState icon={<CalendarDays aria-hidden="true" />} title={t('leaveQueue.emptyTitle')} description={t('leaveQueue.emptyBody')} />
  else
    body = (
      <div className="flex flex-col gap-6">
        <p className="ef-display m-0 text-xl text-[rgb(var(--text-primary))]">
          {waiting.length ? t('leaveQueue.lead', { count: waiting.length, n: n(waiting.length) }) : t('leaveQueue.leadNone')}
        </p>
        {list.data?.partial && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.partial')}</p>}
        {waiting.length > 0 && <GroupedList header={t('leaveQueue.waiting')}>{waiting.map(row)}</GroupedList>}
        {decided.length > 0 && <GroupedList header={t('leaveQueue.decided')}>{decided.map(row)}</GroupedList>}
      </div>
    )

  return (
    <>
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={{ label: t('leaveQueue.back'), href: '/academics' }}
        desktopHeader={
          <div className="mx-auto w-full max-w-3xl px-6 pt-6">
            <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
          </div>
        }
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
      </MobilePageFrame>
      {opened && (
        <LeaveDecisionSheet
          leave={opened}
          name={nameOf(opened) || t('leaveQueue.loadingName')}
          classLine={classOf(names.get(opened.studentId), grade)}
          today={today}
          bs={bs}
          schoolDays={schoolDays}
          closed={closed}
          language={language}
          online={online}
          onDecide={decide}
          onQueue={queue}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}
