/**
 * Confirmations as the shared ConfirmSheet, in place of `window.confirm` and
 * `window.prompt` (#717 PE-01): `ask` resolves true or false, `askReason`
 * resolves the typed reason or null. Render the returned `sheet` once.
 */
import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { ConfirmSheet } from '@edforge/ui'
import { Field, Textarea } from '@edforge/ui/forms'

interface Ask {
  title: string
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
}

interface AskReason extends Ask {
  /** The reason field's label, e.g. "Why it's turned down". */
  reasonLabel: string
}

type Pending = (Ask & { reasonLabel?: string; resolve: (value: string | boolean | null) => void }) | null

export function useConfirm() {
  const { t } = useTranslation('people')
  const [pending, setPending] = useState<Pending>(null)
  const [reason, setReason] = useState('')
  const fieldId = useId()
  const settled = useRef(false)

  const open = (opts: Ask & { reasonLabel?: string }) =>
    new Promise<string | boolean | null>((resolve) => {
      settled.current = false
      setReason('')
      setPending({ ...opts, resolve })
    })
  const finish = (value: string | boolean | null) => {
    if (settled.current) return
    settled.current = true
    pending?.resolve(value)
    setPending(null)
  }

  const ask = (opts: Ask) => open(opts) as Promise<boolean>
  const askReason = (opts: AskReason) => open(opts) as Promise<string | null>
  const needsReason = pending?.reasonLabel !== undefined

  const sheet = (
    <ConfirmSheet
      presentation="sheet"
      open={pending !== null}
      title={pending?.title ?? ''}
      body={
        needsReason ? (
          <span className="flex flex-col gap-3 text-left">
            {pending?.body}
            <Field label={pending?.reasonLabel ?? ''} required controlId={fieldId}>
              <Textarea id={fieldId} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} />
            </Field>
          </span>
        ) : (
          pending?.body
        )
      }
      confirmLabel={pending?.confirmLabel ?? ''}
      cancelLabel={pending?.cancelLabel ?? t('actions.cancel')}
      tone={pending?.tone ?? 'primary'}
      confirmDisabled={needsReason && !reason.trim()}
      onConfirm={() => finish(needsReason ? reason.trim() : true)}
      onCancel={() => finish(needsReason ? null : false)}
    />
  )

  return { ask, askReason, sheet }
}

/** "Discard your changes?" before a dirty form closes. */
export function useDiscardConfirm(dirty: boolean, close: () => void) {
  const { t } = useTranslation('people')
  const { ask, sheet } = useConfirm()
  const requestClose = async () => {
    if (dirty && !(await ask({ title: t('common.phone.discardTitle'), body: t('common.phone.discardBody'), confirmLabel: t('common.phone.discard'), cancelLabel: t('common.phone.keepEditing'), tone: 'danger' }))) return
    close()
  }
  return { requestClose, sheet }
}
