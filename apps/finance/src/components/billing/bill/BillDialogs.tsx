/** Small forms the page opens: a discount on one fee for one student, and a one-off charge. */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, Modal, ModalFooter } from '@edforge/ui'
import { AD_HOC_FEE_TYPES, type AdHocFeeType, type CustomLine } from '../generate-invoice/types'

const LABEL = 'flex flex-col gap-1 text-sm font-semibold text-[rgb(var(--text-primary))]'

export function DiscountDialog({ fee, max, initial, onSave, onClose }: { fee: string; max: number; initial?: { amount: string; reason: string }; onSave: (v: { amount: string; reason: string }) => void; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.discount.${key}`, o)
  const [amount, setAmount] = useState(initial?.amount ?? '')
  const [reason, setReason] = useState(initial?.reason ?? '')
  const n = Number(amount)
  const bad = amount !== '' && (!Number.isFinite(n) || n < 0 || n > max)
  return (
    <Modal presentation="auto" open onClose={onClose} title={k('title', { fee })}>
      <div className="flex flex-col gap-3">
        <label className={LABEL}>
          {k('amount')}
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={bad} />
        </label>
        {bad && <p className="text-sm text-[rgb(var(--state-danger-fg))]">{k('tooLarge')}</p>}
        <label className={LABEL}>
          {k('reason')}
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      </div>
      <ModalFooter>
        <Button variant="secondary" onClick={() => { onSave({ amount: '', reason: '' }); onClose() }}>
          {k('remove')}
        </Button>
        <Button disabled={bad || !reason.trim() || !amount} onClick={() => { onSave({ amount, reason }); onClose() }}>
          {k('save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export function OneOffDialog({ onAdd, onClose }: { onAdd: (line: CustomLine) => void; onClose: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.oneOff.${key}`, o)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [feeType, setFeeType] = useState<AdHocFeeType>('miscellaneous')
  const ok = name.trim().length > 0 && Number(amount) > 0
  return (
    <Modal presentation="auto" open onClose={onClose} title={k('title')} description={k('body')}>
      <div className="flex flex-col gap-3">
        <label className={LABEL}>
          {k('name')}
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={LABEL}>
          {k('amount')}
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <div role="radiogroup" aria-label={k('type')} className="flex flex-wrap gap-1.5">
          {AD_HOC_FEE_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={feeType === type}
              onClick={() => setFeeType(type)}
              className={feeType === type ? 'rounded-full bg-[rgb(var(--crayon-teal-soft))] px-3 py-1 text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]' : 'rounded-full border border-[rgb(var(--border-primary))] px-3 py-1 text-sm text-[rgb(var(--text-secondary))]'}
            >
              {t(`bill.oneOff.types.${type}`)}
            </button>
          ))}
        </div>
      </div>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {k('cancel')}
        </Button>
        <Button disabled={!ok} onClick={() => { onAdd({ id: crypto.randomUUID(), name: name.trim(), amount, feeType }); onClose() }}>
          {k('add')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
