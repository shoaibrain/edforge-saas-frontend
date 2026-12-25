/** A student's waiting request, in the same panel as a staff member's: who it is for, which days and why, and the answer. */
import { useState } from 'react'
import { useDecideStudentLeave } from '@edforge/api-client/hooks'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { DecidePanel, DecideWho } from '@edforge/ui'
import { weekdayOf, type StudentLeaveRow } from '../../lib/people'
import { AnswerFoot } from './AnswerFoot'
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

  const send = async (action: 'approve' | 'reject', note?: string) => {
    setState('sending')
    try {
      await mutateAsync({ studentId: leave.studentId, leaveId: leave.leaveId, action, version: leave.version, ...(note && { note }) })
      setState('idle')
      return true
    } catch {
      setState('failed')
      return false
    }
  }
  const dayOn = (day: string) => t('leaveBoard.ask.dayOn', { weekday: weekdayName(weekdayOf(day), i18n.language), date: format(day, 'monthDay') })
  const { fromDate, toDate, days } = leave
  const when = fromDate === toDate ? dayOn(fromDate) : t(days === 2 ? 'leaveBoard.ask.two' : 'leaveBoard.ask.span', { first: dayOn(fromDate), second: dayOn(toDate), last: dayOn(toDate) })
  const kind = t('leaveBoard.record.kind', { type: t(`leaveBoard.student.category.${leave.category}`) })
  const klass = row.klass && localDigits(row.klass, i18n.language)

  return (
    <DecidePanel
      open
      onClose={onClose}
      title={t('leaveBoard.decide.title')}
      label={t('leaveBoard.decide.for', { name })}
      closeLabel={t('leaveBoard.ask.close')}
      busy={state === 'sending'}
      foot={
        <AnswerFoot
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
      <DecideWho face={{ id: leave.studentId, name, photoUrl: photo }} name={name} meta={[klass, asked(leave.requestedAt)].filter(Boolean).join(' · ')} />
      <div className="px-4 pt-1" data-clarity-mask="true">
        <div className="ef-display text-lg leading-6.5 font-semibold">{t('leaveBoard.decide.what', { kind, length: t('leaveBoard.ask.schoolDays', { count: days, n: n(days) }) })}</div>
        <div className="mt-0.5 text-phone-subhead leading-5.5">{when}</div>
        {leave.reason && <div className="mt-2.5 text-sm leading-5.5 break-words">{t('leaveBoard.decide.quote', { reason: leave.reason })}</div>}
      </div>
    </DecidePanel>
  )
}
