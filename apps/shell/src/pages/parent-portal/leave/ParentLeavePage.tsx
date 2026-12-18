/**
 * A child's leave, for the family (gap 3, screen "student-leave/ask", route
 * /parent-portal/leave): what's coming up and what was earlier, each with its
 * word; Ask for leave opens the sheet. Pushed from Today. While the school's
 * acadStudentLeave switch is off, the page says so calmly and offers nothing.
 */
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, localDigits, useSchoolToday } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { isCode } from '@edforge/api-client/errors'
import { askStudentLeave, type StudentLeave } from '@edforge/api-client/school-life'
import { Button, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, ListRow, MobilePageFrame, StatusWord, useHigToast, useOnlineStatus } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { useSchoolConfiguration, useSettings, useShell } from '../../../lib/shell-context'
import { usePortalCalendarDates } from '../../../hooks/usePortalCalendarDates'
import { usePortalCurrentAcademicYear } from '../../../hooks/usePortalCurrentAcademicYear'
import { useAskStudentLeave, useChangeStudentLeave, useStudentLeaveList } from '../../../hooks/useStudentLeave'
import { getDefaultSchoolDays } from '../../../components/settings/school-wizard/school-wizard.utils'
import { NoActiveChild } from '../../portal-shared/NoActiveChild'
import { useParentPortal } from '../ParentPortalLayout'
import { GUARDIAN_DAYS_AHEAD, GUARDIAN_DAYS_BACK, leaveSpan, type ClosedDays } from './leave-days'
import { LeaveAskSheet, type LeaveAskDraft } from './LeaveAskSheet'
import { LeaveDetailSheet } from './LeaveDetailSheet'
import { leaveStatusWord, shortDay } from './leave-words'

const LEAVE_ASK_KIND = 'student-leave.ask'

interface QueuedAsk extends LeaveAskDraft {
  schoolId: string
  studentId: string
}

/** An offline ask, replayed: LEAVE_OVERLAPS means the school already has it. */
function useLeaveAskQueue() {
  useEffect(
    () =>
      registerSaveHandler<QueuedAsk, unknown>(LEAVE_ASK_KIND, {
        send: async ({ schoolId, studentId, ...draft }) => {
          try {
            return await askStudentLeave(schoolId, studentId, { category: draft.category, fromDate: draft.from, toDate: draft.to, reason: draft.reason }, 'Parent')
          } catch (err) {
            if (isCode(err, 'LEAVE_OVERLAPS')) return null
            throw err
          }
        },
      }),
    [],
  )
}

export default function ParentLeavePage() {
  const { activeChild } = useParentPortal()
  if (!activeChild) return <NoActiveChild />
  return <ParentLeave key={activeChild.studentId} studentId={activeChild.studentId} firstName={activeChild.firstName} childSchoolId={activeChild.schoolId} />
}

function ParentLeave({ studentId, firstName, childSchoolId }: { studentId: string; firstName: string; childSchoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const toast = useHigToast()
  const online = useOnlineStatus()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadStudentLeave')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? childSchoolId
  const settings = useSettings()
  const config = useSchoolConfiguration()
  const { activeSchoolYear } = useShell()
  const today = useSchoolToday()
  const bs = settings?.calendarSystem === 'bikram_sambat'
  const schoolDays = config?.schoolDays?.length ? config.schoolDays : getDefaultSchoolDays(settings?.calendarSystem ?? 'gregorian')
  const { data: year } = usePortalCurrentAcademicYear(schoolId)
  const yearId = activeSchoolYear?.id ?? year?.id ?? ''
  const window = useMemo(() => ({ from: addIsoDays(today, -GUARDIAN_DAYS_BACK - 120), to: addIsoDays(today, GUARDIAN_DAYS_AHEAD) }), [today])
  const calendar = usePortalCalendarDates(on ? schoolId : '', yearId, window)
  const list = useStudentLeaveList(schoolId, studentId, 'Parent', on)
  const ask = useAskStudentLeave(schoolId, studentId, 'Parent')
  const change = useChangeStudentLeave(schoolId, 'Parent')
  const [asking, setAsking] = useState<Partial<LeaveAskDraft> | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  useLeaveAskQueue()

  const closed: ClosedDays = useMemo(() => {
    const map = new Map<string, { name?: string }>()
    for (const d of calendar.data?.items ?? []) {
      if (d.isHoliday || !d.isInstructionalDay) map.set(d.date.slice(0, 10), { name: d.name })
    }
    return map
  }, [calendar.data])

  const n = (v: number) => localDigits(String(v), language)
  const day = (iso: string) => shortDay(iso, language)
  const rangeOf = (l: StudentLeave) => (l.fromDate === l.toDate ? day(l.fromDate) : t('leave.range', { from: day(l.fromDate), to: day(l.toDate) }))
  const daysOf = (l: StudentLeave) => leaveSpan(l.fromDate, l.toDate, schoolDays, closed).schoolDays

  const items = list.data ?? []
  const coming = items.filter((l) => l.toDate >= today && l.status !== 'cancelled').sort((a, b) => a.fromDate.localeCompare(b.fromDate))
  const earlier = items.filter((l) => !coming.includes(l)).sort((a, b) => b.fromDate.localeCompare(a.fromDate))
  const awayDays = items.filter((l) => l.status === 'approved' && l.fromDate <= today).reduce((sum, l) => sum + leaveSpan(l.fromDate, l.toDate <= today ? l.toDate : today, schoolDays, closed).schoolDays, 0)
  const opened = items.find((l) => l.leaveId === openId) ?? null

  const send = async (draft: LeaveAskDraft) => {
    await ask.mutateAsync({ category: draft.category, fromDate: draft.from, toDate: draft.to, reason: draft.reason })
    const count = leaveSpan(draft.from, draft.to, schoolDays, closed).schoolDays
    setAsking(null)
    toast({ message: t('leave.sent', { count, n: n(count), name: firstName }) })
  }
  const queue = (draft: LeaveAskDraft) => {
    enqueueSave<QueuedAsk>({ kind: LEAVE_ASK_KIND, payload: { ...draft, schoolId, studentId }, subject: { studentId }, label: t('leave.queuedLabel', { name: firstName }) })
    setAsking(null)
    toast({ message: t('leave.queued') })
  }
  const cancel = async (leave: StudentLeave) => {
    await change.mutateAsync({ leave, body: { action: 'cancel', version: leave.version } })
    setOpenId(null)
    toast({ message: t('leave.cancelled', { name: firstName }) })
  }

  const title = t('leave.pageTitle', { name: firstName })
  const back = { label: t('leave.back'), href: '/parent-portal' }
  const row = (l: StudentLeave) => {
    const word = leaveStatusWord(l, t)
    const count = daysOf(l)
    return (
      <ListRow
        key={l.leaveId}
        title={`${t(`leave.kinds.${l.category}`)} · ${rangeOf(l)}`}
        subtitle={t('leave.rowSub', { count, n: n(count) })}
        badge={<StatusWord tone={word.tone} label={word.label} />}
        onPress={() => setOpenId(l.leaveId)}
      />
    )
  }
  const askButton = (
    <Button variant={items.length ? 'outline' : 'primary'} className="min-h-11 self-start" onClick={() => setAsking({})}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('leave.askButton')}
    </Button>
  )

  let body: React.ReactNode
  if (switches.status === 'loading' || (on && list.isLoading)) {
    body = <GroupedListSkeleton rows={3} label={title} />
  } else if (!on) {
    body = <p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('leave.off', { name: firstName })}</p>
  } else if (list.isError) {
    body = <ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void list.refetch()}>{t('leave.tryAgain')}</Button>} />
  } else if (!items.length) {
    body = <EmptyState icon={<CalendarDays aria-hidden="true" />} title={t('leave.emptyTitle', { name: firstName })} description={t('leave.emptyBody', { name: firstName })} action={askButton} />
  } else {
    body = (
      <div className="flex flex-col gap-6">
        <p className="ef-display m-0 text-xl text-[rgb(var(--text-primary))]">
          {awayDays ? t('leave.lead', { count: awayDays, n: n(awayDays), name: firstName }) : t('leave.leadNone', { name: firstName })}
        </p>
        {coming.length > 0 && <GroupedList header={t('leave.comingUp')}>{coming.map(row)}</GroupedList>}
        {earlier.length > 0 && <GroupedList header={t('leave.earlier')}>{earlier.map(row)}</GroupedList>}
        {askButton}
      </div>
    )
  }

  return (
    <>
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={back}
        desktopHeader={
          <div className="mx-auto w-full max-w-2xl px-6 pt-6">
            <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
          </div>
        }
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
      </MobilePageFrame>
      {asking && (
        <LeaveAskSheet
          childFirstName={firstName}
          today={today}
          bs={bs}
          schoolDays={schoolDays}
          closed={closed}
          language={language}
          online={online}
          onSend={send}
          onQueue={queue}
          onClose={() => setAsking(null)}
          initial={asking}
        />
      )}
      {opened && (
        <LeaveDetailSheet
          leave={opened}
          childFirstName={firstName}
          today={today}
          bs={bs}
          schoolDays={schoolDays}
          closed={closed}
          language={language}
          onCancel={cancel}
          onAskAgain={() => {
            setOpenId(null)
            setAsking({ category: opened.category, reason: opened.reason })
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}
