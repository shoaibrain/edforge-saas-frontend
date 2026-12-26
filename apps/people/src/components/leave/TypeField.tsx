/** Which leave: the school's own types, as chips while there are few and a menu past five. */
import { useId } from 'react'
import type { LeaveType } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useTenantContext } from '@edforge/forms'
import { QueuePicker } from '@edforge/ui'
import { ChoiceChips } from '@edforge/ui/forms'
import { leaveTypeKey, offeredLeaveTypes } from '../../lib/people'

const MOST_CHIPS = 5

export function TypeField({ value, onChange }: { value: LeaveType | undefined; onChange: (type: LeaveType) => void }) {
  const { t } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  const id = useId()
  const types = offeredLeaveTypes(archetype)
  const field = { value, onChange: (v: string) => onChange(v as LeaveType), options: types.map((v) => ({ value: v as string, label: t(leaveTypeKey(v, archetype)) })) }
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <span id={id} className="ef-fld-label">{t('leaveBoard.ask.which')}</span>
      {types.length > MOST_CHIPS ? <QueuePicker look="field" labelledBy={id} label={t('leaveBoard.ask.which')} placeholder={t('leaveBoard.ask.choose')} {...field} /> : <ChoiceChips aria-labelledby={id} {...field} />}
    </div>
  )
}
