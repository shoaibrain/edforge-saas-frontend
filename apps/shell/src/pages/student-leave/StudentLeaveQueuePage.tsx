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
import { addIsoDays, formatSchoolTime, localDigits } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { decideStudentLeave, listLeaveQueue, studentLeaveKeys, type StudentLeave } from '@edforge/api-client/school-life'
import { useQuery } from '@tanstack/react-query'
import { Avatar, Button, EmptyState, ErrorState, GroupedListSkeleton, ListRow, MobilePageFrame, useHigToast, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { LabelledGroup } from '../../components/LabelledGroup'
import { useAppStore } from '../../stores/app.store'
import { useChangeStudentLeave } from '../../hooks/useStudentLeave'
import { leaveSpan, monthOf } from '../parent-portal/leave/leave-days'
import { shortDay, shortSpan } from '../parent-portal/leave/leave-words'
import { useLeaveCalendar } from '../parent-portal/leave/useLeaveCalendar'
import { LeaveDecisionSheet } from './LeaveDecisionSheet'
import { LeaveMonthBoard, monthTitle } from './LeaveMonthBoard'
import { mayDecide, splitQueue } from './queue-model'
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
  const [boardMonth, setBoardMonth] = useState(() => monthOf(today, bs))
  const isPhone = useIsPhone()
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
  const fresh = list.dataUpdatedAt ? formatSchoolTime(new Date(list.dataUpdatedAt).toISOString(), { language }) : null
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

  const nameLine = (l: StudentLeave) => {
    const s = names.get(l.studentId)
    return s ? `${s.firstName} ${s.lastName}` : t('leaveQueue.loadingName')
  }
  const classShort = (l: StudentLeave) => {
    const s = names.get(l.studentId)
    return s?.gradeLevel ? `${s.gradeLevel}${s.classSection ? ` ${s.classSection}` : ''}` : ''
  }
  const askedLine = (l: StudentLeave) =>
    l.requestedAt.slice(0, 10) === today
      ? t('leaveQueue.askedToday', { time: formatSchoolTime(l.requestedAt, { language }) })
      : t('leaveQueue.askedOn', { day: shortDay(l.requestedAt.slice(0, 10), language) })
  const row = (l: StudentLeave, extra?: string) => {
    const count = leaveSpan(l.fromDate, l.toDate, schoolDays, closed).schoolDays
    const k = classShort(l)
    return (
      <ListRow
        key={l.leaveId}
        title={
          <span data-clarity-mask="true">
            {nameLine(l)}
            {k && <span className="ms-1.5 text-sm font-normal text-[rgb(var(--text-secondary))]">{k}</span>}
          </span>
        }
        subtitle={
          <span className="flex flex-col">
            <span>{`${t(`leaveQueue.kinds.${l.category}`)} · ${shortSpan(l.fromDate, l.toDate, language)} · ${t('leaveQueue.days', { count, n: n(count) })}`}</span>
            {extra && <span className="text-phone-footnote">{extra}</span>}
          </span>
        }
        leading={<Avatar name={nameLine(l)} personId={l.studentId} personKind="student" size="md" decorative />}
        onPress={() => setOpenId(l.leaveId)}
        accessory="chevron"
        className={openId === l.leaveId ? 'bg-[rgb(var(--background-tertiary))]' : undefined}
      />
    )
  }

  const awayToday = items.filter((l) => l.status === 'approved' && l.fromDate <= today && l.toDate >= today).length
  const forMe = waiting.filter(mayDecide)
  const others = waiting.filter((l) => !mayDecide(l))
  const coming = decided.filter((l) => l.status === 'approved' && l.toDate >= today).sort((a, b) => a.fromDate.localeCompare(b.fromDate))
  const startsToday = forMe.find((l) => l.fromDate <= today)
  const next = forMe[0]
  const lead = startsToday ? t('leaveQueue.leadToday', { name: nameLine(startsToday) }) : next ? t('leaveQueue.leadNext', { name: nameLine(next), day: shortDay(next.fromDate, language) }) : null
  const monthName = monthTitle(monthOf(today, bs), bs, language)
  const sub = on && list.data ? t('leaveQueue.sub', { waiting: n(waiting.length), away: n(awayToday), month: monthName }) : null

  const title = t('leaveQueue.pageTitle')
  let body: React.ReactNode
  if (switches.status === 'loading' || (on && list.isLoading)) body = <GroupedListSkeleton rows={4} label={title} />
  else if (!on) body = <p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('leaveQueue.off')}</p>
  else if (list.isError) body = <ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void list.refetch()}>{t('leaveQueue.tryAgain')}</Button>} />
  else if (!items.length) body = <EmptyState icon={<CalendarDays aria-hidden="true" />} title={t('leaveQueue.emptyTitle')} description={t('leaveQueue.emptyBody')} />
  else {
    const queueColumn = (
      <div className="flex min-w-0 flex-col gap-6">
        {lead && <p className="m-0 mx-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{lead}</p>}
        {list.data?.partial && <p className="m-0 mx-1 text-sm text-[rgb(var(--text-secondary))]">{t('leaveQueue.partial')}</p>}
        {forMe.length > 0 && (
          <div className="flex flex-col gap-2">
            <LabelledGroup section label={<>{t('leaveQueue.waitingForYou')} <span className="font-sans text-phone-subhead font-normal">{n(forMe.length)}</span></>}>{forMe.map((l) => row(l, askedLine(l)))}</LabelledGroup>
            {fresh && <p className="m-0 mx-4 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('leaveQueue.asOf', { time: fresh })}</p>}
          </div>
        )}
        {others.length > 0 && <LabelledGroup section label={t('leaveQueue.othersWaiting')}>{others.map((l) => row(l, t('leaveQueue.theirTeacher')))}</LabelledGroup>}
        {coming.length > 0 && <LabelledGroup section label={t('leaveQueue.comingUp')}>{coming.map((l) => row(l))}</LabelledGroup>}
      </div>
    )
    body = isPhone ? (
      queueColumn
    ) : (
      <div className="grid items-start gap-6 [grid-template-columns:330px_1fr] xl:[grid-template-columns:360px_1fr]">
        {queueColumn}
        <LeaveMonthBoard
          month={boardMonth}
          onMonthChange={setBoardMonth}
          onToday={() => setBoardMonth(monthOf(today, bs))}
          items={items}
          label={(l) => [names.get(l.studentId)?.firstName ?? '', classShort(l)].filter(Boolean).join(' · ')}
          selectedId={openId}
          onPick={(l) => setOpenId(l.leaveId)}
          today={today}
          bs={bs}
          schoolDays={schoolDays}
          closed={closed}
          language={language}
        />
      </div>
    )
  }

  return (
    <>
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={{ label: t('leaveQueue.back'), href: '/academics' }}
        desktopHeader={
          <div className="w-full px-6 pt-6">
            <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
            {sub && <p className="m-0 mt-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{sub}</p>}
          </div>
        }
      >
        {/* The frame's "Record leave" (staff writing down leave a family asked for in person) needs a student picker that isn't built yet; the POST exists. Follow-up. */}
        <div className="flex w-full flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-5">
          {sub && <p className="m-0 mx-1 hidden text-phone-subhead text-[rgb(var(--text-secondary))] phone:block">{sub}</p>}
          {body}
        </div>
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
