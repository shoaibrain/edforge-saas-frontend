/**
 * Change the sign-in email of a staff login nobody has signed in with yet
 * (a placeholder from an import, a typo). The server reissues the login under
 * a new user id and sends a fresh invite to the new address; the old invite
 * stops working. A reason is required and recorded in the audit history.
 *
 * Retries are safe: a request that got no answer is sent again with the same
 * Idempotency-Key; any answer settles the key, and a same-email retry gets
 * the stored result whatever its key.
 */
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { formatSchoolDate } from '@edforge/date-utils'
import { isPlaceholderEmail, normalizedEmail, shownEmail } from '@edforge/types'
import { InlineAlert, Modal, cn, onVersionConflict } from '@edforge/ui'
import { Field, Input, Textarea } from '@edforge/ui/forms'
import type { ChangeLoginEmailDto, LoginEmailChangeResultDto, StaffResponseDto } from '@aibrains/shared-types'
import { staffKeys, useChangeLoginEmail } from '../../hooks'
import { staffService } from '../../services/staff.service'
import { loginEmailChangeError, type RefusalTone } from '../../lib/staff-lifecycle'

const BTN = 'inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const SECONDARY = 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]'
const PRIMARY = 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]'
const REASON_MAX = 500

export type DialogStaff = Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email' | 'userId'>

export interface ChangeLoginEmailDialogProps {
  staff: DialogStaff
  onClose: () => void
}

export function ChangeLoginEmailDialog({ staff, onClose }: ChangeLoginEmailDialogProps) {
  const { t, i18n } = useTranslation('people')
  const queryClient = useQueryClient()
  const mutation = useChangeLoginEmail(staff.staffId)
  const keys = useRef(new IdempotencyKeys()).current
  const openedUserId = useRef(staff.userId).current
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [email, setEmail] = useState('')
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const [shown, setShown] = useState<{ text: string; tone: RefusalTone } | null>(null)
  const name = `${staff.firstName} ${staff.lastSurname}`.trim()
  const oldEmail = shownEmail(staff.email)

  const next = normalizedEmail(email)
  const emailError = !next
    ? t('changeEmail.form.emailRequired')
    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)
      ? t('changeEmail.form.emailInvalid')
      : isPlaceholderEmail(next)
        ? t('changeEmail.error.notDeliverable', { name: staff.firstName })
        : next === normalizedEmail(staff.email)
          ? t('changeEmail.form.emailSame')
          : undefined
  const reasonText = reason.trim()
  const reasonError = !reasonText ? t('changeEmail.form.reasonRequired') : reasonText.length > REASON_MAX ? t('changeEmail.form.reasonTooLong', { max: REASON_MAX }) : undefined
  const busy = mutation.isPending

  const finished = (result: Pick<LoginEmailChangeResultDto, 'email'> & Partial<Pick<LoginEmailChangeResultDto, 'invitation'>>) => {
    const invite = result.invitation
    toast.success(t('changeEmail.done.title', { name }), {
      description: invite
        ? t('changeEmail.done.invite', {
            email: result.email,
            sent: formatSchoolDate(invite.sentAt, 'medium', { language: i18n.language }),
            expires: formatSchoolDate(invite.expiresAt, 'medium', { language: i18n.language }),
          })
        : t('changeEmail.done.inviteSoon', { email: result.email }),
    })
    onClose()
  }

  /** EMAIL_UNCHANGED: done already when the record now names another login than the one this dialog opened with. */
  const checkUnchanged = async () => {
    const fresh = await queryClient.fetchQuery({ queryKey: staffKeys.detail(staff.staffId), queryFn: () => staffService.getStaff(staff.staffId), staleTime: 0 }).catch(() => undefined)
    if (fresh?.userId && fresh.userId !== openedUserId) finished({ email: fresh.email })
    else {
      setStep('form')
      setShown({ text: t('changeEmail.form.emailSame'), tone: 'warning' })
    }
  }

  const send = async (body: ChangeLoginEmailDto, retried = false): Promise<void> => {
    try {
      const result = await mutation.mutateAsync({ data: body, idempotencyKey: keys.keyFor(body) })
      keys.settle(body)
      finished(result)
    } catch (err) {
      const outcome = loginEmailChangeError(err, t, staff.firstName)
      if (outcome.kind !== 'keepKey') keys.settle(body, err)
      switch (outcome.kind) {
        case 'retry':
          if (!retried) return send(body, true)
          setShown({ text: t('changeEmail.error.generic', { name: staff.firstName }), tone: 'warning' })
          return
        case 'keepKey':
          setShown({ text: t('changeEmail.error.inProgress', { name: staff.firstName }), tone: 'warning' })
          return
        case 'unchanged':
          return checkUnchanged()
        case 'silent':
          return
        case 'shown':
          if (outcome.reload) {
            void onVersionConflict(queryClient, [staffKeys.detail(staff.staffId), staffKeys.lists()], outcome.text)
            onClose()
            return
          }
          setShown({ text: outcome.text, tone: outcome.tone })
      }
    }
  }

  const proceed = () => {
    setTouched(true)
    if (emailError || reasonError) return
    setShown(null)
    setStep('confirm')
  }
  const submit = () => {
    setShown(null)
    void send({ action: 'change_email', email: next, reason: reasonText })
  }

  const footer =
    step === 'form' ? (
      <>
        <button type="button" className={cn(BTN, SECONDARY)} onClick={onClose}>{t('actions.cancel')}</button>
        <button type="button" className={cn(BTN, PRIMARY)} onClick={proceed}>{t('changeEmail.form.continue')}</button>
      </>
    ) : (
      <>
        <button type="button" className={cn(BTN, SECONDARY)} onClick={() => setStep('form')} disabled={busy}>{t('changeEmail.confirm.back')}</button>
        <button type="button" className={cn(BTN, PRIMARY)} onClick={submit} disabled={busy} aria-busy={busy}>{t('changeEmail.confirm.submit')}</button>
      </>
    )

  return (
    <Modal
      open
      presentation="auto"
      size="lg"
      sheetHeight="auto"
      onClose={() => !busy && onClose()}
      title={t('changeEmail.title', { name })}
      description={t('changeEmail.description')}
      footer={footer}
    >
      <div className="flex flex-col gap-3.5">
        {shown && <InlineAlert variant={shown.tone}>{shown.text}</InlineAlert>}
        {step === 'form' ? (
          <>
            <Field label={t('changeEmail.form.current')} optionalText="" controlId="change-email-current">
              <Input id="change-email-current" value={oldEmail ?? t('changeEmail.placeholderAddress')} readOnly />
            </Field>
            <Field label={t('changeEmail.form.email')} optionalText="" required helperText={t('changeEmail.form.emailHint')} error={touched ? emailError : undefined} controlId="change-email-new">
              <Input id="change-email-new" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t('changeEmail.form.reason')} optionalText="" required helperText={t('changeEmail.form.reasonHint')} error={touched ? reasonError : undefined} controlId="change-email-reason">
              <Textarea id="change-email-reason" rows={3} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </>
        ) : (
          <div className="flex flex-col gap-2 rounded-xl border border-[rgb(var(--border-primary)/0.6)] px-3.5 py-3 text-sm">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{t('changeEmail.confirm.heading', { name })}</b>
            <span className="text-[rgb(var(--text-secondary))]">{oldEmail ? t('changeEmail.confirm.from', { email: oldEmail }) : t('changeEmail.confirm.fromPlaceholder')}</span>
            <span className="font-medium text-[rgb(var(--text-primary))]">{t('changeEmail.confirm.to', { email: next })}</span>
            <span className="text-[rgb(var(--text-secondary))]">{t('changeEmail.confirm.note', { name: staff.firstName })}</span>
          </div>
        )}
      </div>
    </Modal>
  )
}
