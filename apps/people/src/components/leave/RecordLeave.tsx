/**
 * Record leave on someone's behalf (they phoned in): who, the type, the days,
 * a half day, why. It is saved and approved in one go (a create, then the
 * approval), so it counts as away at once.
 */
import { useMemo, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import type { LeaveType } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Button, QuickLookPanel, cn } from '@edforge/ui'
import { Combobox, Field, Textarea } from '@edforge/ui/forms'
import { leaveSeries, leaveTypeKey, offeredLeaveTypes, type PersonRow } from '../../lib/people'
import { ChoiceChip, Segmented } from '../people-ui/choices'
import { SERIES_FILL } from '../people-ui/tones'
import { SchoolDateField } from '../people-ui/SchoolDateField'

export interface RecordLeaveInput {
  staffId: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  half: boolean
  reason: string
}

export function RecordLeave({ people, onClose, onSave, busy, defaultDay, defaultStaffId }: {
  people: readonly PersonRow[]
  onClose: () => void
  onSave: (input: RecordLeaveInput) => void
  busy: boolean
  defaultDay?: string
  /** The person to record leave for, when opened from their profile. */
  defaultStaffId?: string
}) {
  const { t } = useTranslation('people')
  const { today } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const [staffId, setStaffId] = useState<string | null>(defaultStaffId ?? null)
  const [type, setType] = useState<LeaveType>('sick')
  const [from, setFrom] = useState(defaultDay ?? today)
  const [to, setTo] = useState(defaultDay ?? today)
  const [half, setHalf] = useState(false)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const options = useMemo(() => people.filter((p) => p.onStaff).map((p) => ({ value: p.id, label: p.name })), [people])
  const end = half ? from : to
  const bad = !staffId || !from || !end || end < from
  return (
    <QuickLookPanel
      label={t('leaveBoard.record.title')}
      onClose={onClose}
      closeLabel={t('staffLook.close')}
      top={
        <span className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-[rgb(var(--area-people-ink))]" aria-hidden="true" />
          <b className="text-lg text-[rgb(var(--text-primary))]">{t('leaveBoard.record.title')}</b>
        </span>
      }
      actions={
        <>
          <Button className="flex-1" isLoading={busy} onClick={() => (bad ? setTried(true) : onSave({ staffId: staffId!, leaveType: type, startDate: from, endDate: end, half, reason: reason.trim() }))}>
            {t('leaveBoard.record.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>{t('addStaff.cancel')}</Button>
        </>
      }
    >
      <Combobox label={t('leaveBoard.record.who')} required error={tried && !staffId ? t('addStaff.error.required') : undefined} options={options} value={staffId} onChange={setStaffId} placeholder={t('leaveBoard.record.whoPh')} />
      <div className="flex flex-col gap-2">
        <span id="record-type" className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('leaveBoard.record.type')}</span>
        <div role="radiogroup" aria-labelledby="record-type" className="flex flex-wrap gap-2">
          {offeredLeaveTypes(archetype).map((lt) => (
            <ChoiceChip key={lt} on={type === lt} tone="neutral" icon={<i className={cn('block h-2.5 w-2.5 rounded-full', SERIES_FILL[leaveSeries(lt)])} />} onClick={() => setType(lt)}>
              {t(leaveTypeKey(lt, archetype))}
            </ChoiceChip>
          ))}
        </div>
      </div>
      <Segmented label={t('leaveBoard.record.length')} value={half ? 'half' : 'full'} options={[{ value: 'full', label: t('leaveBoard.record.fullDays') }, { value: 'half', label: t('leaveBoard.record.halfDay') }]} onChange={(v) => setHalf(v === 'half')} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SchoolDateField label={half ? t('leaveBoard.record.on') : t('leaveBoard.record.from')} id="record-from" required value={from} onChange={(d) => { setFrom(d); if (to < d) setTo(d) }} />
        {!half && <SchoolDateField label={t('leaveBoard.record.to')} id="record-to" required value={to} onChange={setTo} error={tried && to < from ? t('leaveBoard.record.order') : undefined} />}
      </div>
      <Field label={t('leaveBoard.record.why')} controlId="record-why">
        <Textarea id="record-why" rows={2} maxLength={500} value={reason} placeholder={t('leaveBoard.record.whyPh')} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </QuickLookPanel>
  )
}
