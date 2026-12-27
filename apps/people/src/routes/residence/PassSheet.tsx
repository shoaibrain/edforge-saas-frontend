/**
 * One pass: what was asked, who collects, the last passes, and the one decision
 * it is waiting for. The line above the button says what saying yes does.
 */
import { useRef, useState } from 'react'
import type { ResidentialLeaveResponseDto } from '@aibrains/shared-types'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { useDecidePass, useMarkPassOut, useMarkPassReturned, usePasses } from '@edforge/api-client/hooks'
import { useSchoolSettings } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, RecordGroup, RecordRow, Sheet } from '@edforge/ui'
import { familyOf, nightsAway } from '../../lib/care-transport/passes'
import { usePassWords } from './usePassWords'

interface PassSheetProps {
  schoolId: string
  pass: ResidentialLeaveResponseDto
  /** May mark the student out and back. */
  decides: boolean
  /** May say yes or no to a request. */
  agrees: boolean
  room?: string
  student?: { firstName?: string; currentGradeLevel?: string; classSection?: string }
  onClose: () => void
  /** The pass changed under the sheet: read it again. */
  onStale: () => void
}

export function PassSheet({ schoolId, pass, decides, agrees, room, student, onClose, onStale }: PassSheetProps) {
  const { t } = useTranslation('people')
  const words = usePassWords(useSchoolSettings()?.timezone)
  const decide = useDecidePass(schoolId)
  const gone = useMarkPassOut(schoolId)
  const back = useMarkPassReturned(schoolId)
  const earlier = usePasses(schoolId, { status: 'all', studentId: pass.studentId })
  const [failed, setFailed] = useState(false)
  // Two presses in one frame both see the write as not started yet.
  const sending = useRef(false)
  const family = familyOf(pass)
  // The server refuses a yes until a parent agrees; no is always open.
  const waiting = family === 'waiting'
  const busy = decide.isPending || gone.isPending || back.isPending
  const name = student?.firstName ?? pass.studentName?.split(' ')[0] ?? ''

  const run = (action: () => Promise<unknown>, done: string) => async () => {
    if (busy || sending.current) return
    sending.current = true
    setFailed(false)
    try {
      await action()
      toast.success(done)
      onClose()
    } catch (error) {
      // Answered elsewhere since the list was read: the refetch draws it, not a failed save.
      if (readApiError(error).code === 'RESIDENTIAL_LEAVE_AWAITING_FAMILY') onStale()
      else setFailed(true)
    } finally {
      sending.current = false
    }
  }
  const agree = run(() => decide.mutateAsync({ leaveId: pass.leaveId, decision: 'approve' }), t('passes.agreed', { name }))
  const refuse = run(() => decide.mutateAsync({ leaveId: pass.leaveId, decision: 'reject' }), t('passes.refused', { name }))
  const leave = run(() => gone.mutateAsync({ leaveId: pass.leaveId }), t('passes.goneNow', { name }))
  const arrive = run(() => back.mutateAsync({ leaveId: pass.leaveId }), t('passes.backNow', { name }))

  const nights = nightsAway(pass.expectedOut, pass.expectedReturn)
  const last = (earlier.data ?? []).filter((p) => p.leaveId !== pass.leaveId && p.status === 'returned').slice(0, 3)
  const grade = student?.currentGradeLevel ? t('rooms.grade', { grade: [student.currentGradeLevel, student.classSection].filter(Boolean).join(' ') }) : ''

  const actions = !decides ? null : pass.status === 'requested' ? agrees && (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]"><span id="pass-why">{waiting ? t('passes.onceAgreed', { name }) : t('passes.sayingYes', { name, when: words.when(pass.expectedReturn) })}</span></p>
      <div className="flex gap-2">
        <button type="button" className="ef-btn gray flex-1" onClick={() => void refuse()}>{t('passes.sayNo')}</button>
        <button type="button" className="ef-btn filled flex-[2]" onClick={() => { if (!waiting) void agree() }} aria-disabled={busy || waiting || undefined} aria-describedby={waiting ? 'pass-why' : undefined}>{failed ? t('passes.again') : t('passes.letGo', { name })}</button>
      </div>
    </div>
  ) : pass.status === 'approved' ? (
    <button type="button" className="ef-btn filled" onClick={() => void leave()} aria-disabled={busy || undefined}>{t('passes.markGone')}</button>
  ) : pass.status === 'out' ? (
    <button type="button" className="ef-btn filled" onClick={() => void arrive()} aria-disabled={busy || undefined}>{t('passes.markBack')}</button>
  ) : null

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('passes.sheet')}
      footer={
        actions && (
          <>
            {failed && <p role="alert" className="m-0 mb-2 text-phone-footnote text-[rgb(var(--state-danger-fg))]">{t('passes.failed')}</p>}
            {actions}
          </>
        )
      }
    >
      <div className="flex flex-col gap-4" data-clarity-mask="true">
        <div className="flex items-center gap-3">
          <Avatar decorative name={pass.studentName} size="lg" />
          <div>
            <b className="text-lg font-semibold text-[rgb(var(--text-primary))]">{pass.studentName}</b>
            <div className="text-phone-footnote text-[rgb(var(--text-secondary))]">{[grade, room ? t('rooms.sheetRoom', { room }) : ''].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div>
          <p className="ef-display m-0 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">
            {pass.destination ?? pass.reason}
            {nights > 0 ? `, ${t('passes.nights', { count: nights })}` : ''}
          </p>
          <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{words.span(pass.expectedOut, pass.expectedReturn)}</p>
          {pass.destination && <p className="m-0 mt-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]">“{pass.reason}”</p>}
        </div>
        {family && family !== 'declined' && (
          <RecordGroup heading={t('passes.parent')} className="mb-0">
            <RecordRow title={t(waiting ? 'passes.parentWaiting' : 'passes.parentAgreed')} />
          </RecordGroup>
        )}
        {!pass.collectedBy && family && (
          <RecordGroup heading={t('passes.collects')} className="mb-0">
            <RecordRow title={t('passes.noCollector')} sub={t('passes.noCollectorSub', { name })} />
          </RecordGroup>
        )}
        {pass.collectedBy && (
          <RecordGroup heading={t('passes.collects')} className="mb-0">
            <RecordRow title={pass.collectedBy} />
          </RecordGroup>
        )}
        {last.length > 0 && (
          <RecordGroup heading={t('passes.lastOnes')} className="mb-0">
            {last.map((p) => (
              <RecordRow
                key={p.leaveId}
                title={`${p.destination ?? p.reason} · ${words.day(p.expectedOut)}`}
                value={p.actualReturn && p.actualReturn > p.expectedReturn ? t('passes.cameLate') : t('passes.onTime')}
              />
            ))}
          </RecordGroup>
        )}
      </div>
    </Sheet>
  )
}
