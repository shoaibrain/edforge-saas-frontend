/**
 * A student's waiting request, in the same panel as a staff member's: who it is
 * for, which days and why, and the answer. When someone else answers it first,
 * the panel says who and what, with nothing left to press.
 */
import { useContext, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { ABACContext } from '@edforge/abac'
import { useDecideStudentLeave, useStudentLeave } from '@edforge/api-client/hooks'
import { listStudentLeave } from '@edforge/api-client/school-life'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { DecidePanel, DecideWho, StatusWord } from '@edforge/ui'
import { useUserName } from '../../hooks/useUserName'
import { weekdayOf, type StudentLeaveRow } from '../../lib/people'
import { AnswerFoot } from './AnswerFoot'
import { PanelFoot } from './PanelFoot'
import { useLeaveWords } from './leave-words'

export function DecideStudentLeave({ schoolId, row, onClose }: { schoolId: string; row: StudentLeaveRow; onClose: () => void }) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const { n, asked } = useLeaveWords()
  const { mutateAsync } = useDecideStudentLeave(schoolId, 'Staff')
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')
  const { leave } = row
  const name = row.name ?? t('leaveBoard.student.unnamed')
  const photo = useApiImage(row.photoUrl ? rowPhotoPath(row.photoUrl) : null)

  const me = useContext(ABACContext)?.user?.id
  const theirs = useStudentLeave(schoolId, leave.studentId, { role: 'Staff' })
  const [answered, setAnswered] = useState(false)
  const latest = theirs.data?.items.find((l) => l.leaveId === leave.leaveId)
  const settled = !answered && state !== 'sending' && latest && latest.status !== 'pending' ? latest : undefined
  const by = settled?.status === 'cancelled' ? settled.cancelledBy : settled?.decidedBy
  const at = settled?.status === 'cancelled' ? settled.cancelledAt : settled?.decidedAt
  const byName = useUserName(by)

  const send = async (action: 'approve' | 'reject', note?: string) => {
    setState('sending')
    try {
      await mutateAsync({ studentId: leave.studentId, leaveId: leave.leaveId, action, version: leave.version, ...(note && { note }) })
      setAnswered(true)
      setState('idle')
      return true
    } catch {
      // The first try may have landed with only the reply lost.
      const now = await listStudentLeave(schoolId, leave.studentId, 'Staff').then((r) => r.items.find((l) => l.leaveId === leave.leaveId), () => undefined)
      const mine = !!now && now.decidedBy === me && now.status === (action === 'approve' ? 'approved' : 'rejected')
      setAnswered(mine)
      setState(mine ? 'idle' : 'failed')
      return mine
    }
  }
  const dayOn = (day: string) => t('leaveBoard.ask.dayOn', { weekday: weekdayName(weekdayOf(day), i18n.language), date: format(day, 'monthDay') })
  const { fromDate, toDate, days } = leave
  const when = fromDate === toDate ? dayOn(fromDate) : t(days === 2 ? 'leaveBoard.ask.two' : 'leaveBoard.ask.span', { first: dayOn(fromDate), second: dayOn(toDate), last: dayOn(toDate) })
  const kind = t('leaveBoard.record.kind', { type: t(`leaveBoard.student.category.${leave.category}`) })
  const klass = row.klass && localDigits(row.klass, i18n.language)
  const who = byName ?? t('leaveBoard.decide.someone')
  const time = at ? formatSchoolTime(at, { language: i18n.language }) : ''

  return (
    <DecidePanel
      open
      onClose={onClose}
      title={t('leaveBoard.decide.title')}
      label={t('leaveBoard.decide.for', { name })}
      closeLabel={t('leaveBoard.ask.close')}
      busy={state === 'sending'}
      foot={
        settled ? <PanelFoot sum={t('leaveBoard.decide.nothingNow')} /> : <AnswerFoot
          sum={t('leaveBoard.decide.noAttendance')}
          state={state}
          approveLabel={t('leaveBoard.decide.approve', { count: days, n: n(days) })}
          whySeen={t('leaveBoard.decide.whySeenFamily')}
          unchanged={t('leaveBoard.decide.failedRestFamily')}
          approved={t('leaveBoard.decide.approved', { name })}
          approve={() => send('approve')}
          turnDown={(reason) => send('reject', reason)}
          clear={() => setState('idle')}
          onClose={onClose}
        />
      }
    >
      {settled && (
        <div role="status" className="ef-banner mx-4 mb-3" data-clarity-mask="true">
          <RefreshCw aria-hidden="true" />
          <span><b>{t('leaveBoard.decide.changed')}</b> {t(`leaveBoard.decide.by.${settled.status}`, { name: who, time })}</span>
        </div>
      )}
      <DecideWho face={{ id: leave.studentId, name, photoUrl: photo }} name={name} meta={[klass, asked(leave.requestedAt)].filter(Boolean).join(' · ')} />
      <div className="px-4 pt-1" data-clarity-mask="true">
        {settled && (
          <div className="mb-3 flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <StatusWord tone={settled.status === 'approved' ? 'success' : 'neutral'} label={t(`leaveBoard.decide.status.${settled.status}`)} />
            <span>{t('leaveBoard.decide.byLine', { name: who, time })}</span>
          </div>
        )}
        <div className="ef-display text-lg leading-6.5 font-semibold">{t('leaveBoard.decide.what', { kind, length: t('leaveBoard.ask.schoolDays', { count: days, n: n(days) }) })}</div>
        <div className="mt-0.5 text-phone-subhead leading-5.5">{when}</div>
        {settled?.decisionNote && <div className="mt-2.5 text-sm leading-5.5 break-words">{t('leaveBoard.decide.note', { note: settled.decisionNote })}</div>}
        {leave.reason && <div className="mt-2.5 text-sm leading-5.5 break-words">{t('leaveBoard.decide.quote', { reason: leave.reason })}</div>}
      </div>
    </DecidePanel>
  )
}
