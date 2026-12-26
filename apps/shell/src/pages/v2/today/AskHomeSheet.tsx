import { useState, useRef } from 'react'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, Input, Sheet } from '@edforge/ui'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { readApiError } from '@edforge/api-client/errors'
import { useAskForPass } from './useMyRoom'
import { zonedInstant } from './zoned-instant'

const LABEL = 'flex flex-col gap-1.5 text-sm font-semibold text-text-secondary'

export function AskHomeSheet({ schoolId, studentId, onClose, onSent }: { schoolId: string; studentId: string; onClose: () => void; onSent: () => void }) {
  const { t } = useTranslation('portal')
  const settings = useSettings()
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  const [from, setFrom] = useState('')
  const [fromTime, setFromTime] = useState('')
  const [back, setBack] = useState('')
  const [backTime, setBackTime] = useState('')
  const [reason, setReason] = useState('')
  const [destination, setDestination] = useState('')
  const ask = useAskForPass(schoolId, studentId)
  // Two presses in one frame both see the write as not started yet; the second would be refused and read as a failure.
  const sending = useRef(false)

  const out = zonedInstant(from, fromTime, zone)
  const returns = zonedInstant(back, backTime, zone)
  const wrong = out && returns ? (returns <= out ? t('myRoom.late') : returns <= new Date().toISOString() ? t('myRoom.past') : null) : null
  const ready = !!out && !!returns && !wrong && !!reason.trim()

  const send = () => {
    if (!ready || sending.current) return
    sending.current = true
    ask.mutate(
      { expectedOut: out, expectedReturn: returns, reason: reason.trim(), ...(destination.trim() && { destination: destination.trim() }) },
      { onSuccess: onSent, onSettled: () => void (sending.current = false) },
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      closeDisabled={ask.isPending}
      title={t('myRoom.goHome')}
      description={t('myRoom.goHomeSub')}
      footer={<Button className="w-full" onClick={send} disabled={!ready} isLoading={ask.isPending}>{t('myRoom.send')}</Button>}
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <DateInput label={t('myRoom.leaveDay')} value={from} onChange={setFrom} calendarSystem={settings.calendarSystem} today={today} />
          <label className={LABEL}>{t('myRoom.leaveTime')}<Input type="time" value={fromTime} onChange={(e) => setFromTime(e.target.value)} /></label>
          <DateInput label={t('myRoom.backDay')} value={back} onChange={setBack} calendarSystem={settings.calendarSystem} today={today} />
          <label className={LABEL}>{t('myRoom.backTime')}<Input type="time" value={backTime} onChange={(e) => setBackTime(e.target.value)} /></label>
        </div>
        <label className={LABEL}>{t('myRoom.reason')}<Input value={reason} maxLength={500} placeholder={t('myRoom.reasonHint')} onChange={(e) => setReason(e.target.value)} /></label>
        <label className={LABEL}>{t('myRoom.destination')}<Input value={destination} maxLength={200} onChange={(e) => setDestination(e.target.value)} /></label>
        {(wrong || ask.isError) && <p role="alert" className="m-0 text-sm text-status-error">{wrong ?? t(readApiError(ask.error).code === 'RESIDENTIAL_LEAVE_OPEN' ? 'myRoom.alreadyAsked' : 'myRoom.failed')}</p>}
      </div>
    </Sheet>
  )
}
