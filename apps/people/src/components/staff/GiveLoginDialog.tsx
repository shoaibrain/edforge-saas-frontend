/**
 * Give a staff member a login, as on the canvas: the person in the head, the
 * email they sign in with, what the login lets them do, and the email they
 * get now. The server links the workspace's account that has their email, or
 * makes one and emails the invite; the school roles of their current
 * assignments come with it. Refusals show in place.
 */
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { personPicture } from '@edforge/ui/avatar'
import { localDigits } from '@edforge/date-utils'
import { isPlaceholderEmail, shownEmail } from '@edforge/types'
import { Link } from '@tanstack/react-router'
import { Avatar, InlineAlert, Modal, cn } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useGiveLogin, useSchools } from '../../hooks'
import { jobKey, suggestedSignInRole, teaches, type PersonRow } from '../../lib/people'
import { SOFT } from '../people-ui/tones'
import { useStaffRefusal } from './useStaffRefusal'

const BTN = 'inline-flex h-11 items-center justify-center rounded-xl md:h-10 px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export interface GiveLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email'> & Partial<Pick<StaffResponseDto, 'role' | 'title' | 'primarySchoolId'>>
  /** The roster row, for the classrooms and students the login opens. */
  row?: Pick<PersonRow, 'teaching'>
  onClose: () => void
}

export function GiveLoginDialog({ staff, row, onClose }: GiveLoginDialogProps) {
  const { t, i18n } = useTranslation('people')
  const mutation = useGiveLogin()
  const { schoolMap } = useSchools()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const name = `${staff.firstName} ${staff.lastSurname}`
  const n = (v: number) => localDigits(v, i18n.language)
  const school = staff.primarySchoolId ? schoolMap.get(staff.primarySchoolId) : undefined
  const job = staff.role ? t(jobKey(staff.role), { defaultValue: staff.role }) : ''
  const rooms = row?.teaching.classrooms.length ?? 0
  const students = row?.teaching.students ?? 0
  const role = staff.role ? suggestedSignInRole(staff.role) : undefined
  // A placeholder can't receive the invite; the server refuses it (400 EMAIL_NOT_DELIVERABLE).
  const placeholder = isPlaceholderEmail(staff.email)
  const able = [
    ...(rooms > 0 ? [t('giveLogin.able.rooms', { count: rooms, n: n(rooms) })] : []),
    ...(students > 0 ? [t('giveLogin.able.guardians', { n: n(students) })] : []),
    ...(rooms === 0 && role ? [t('giveLogin.able.signIn', { role: t(`lifecycle.schoolRole.${role}`, { defaultValue: role }) })] : []),
  ]

  const submit = () => {
    clear()
    mutation.mutate(staff.staffId, {
      onSuccess: ({ outcome, accessStatus }) => {
        if (outcome === 'created') {
          toast.success(t('giveLogin.done.created', { name }), { description: t('giveLogin.done.createdNote', { email: shownEmail(staff.email) ?? '' }) })
        } else if (accessStatus === 'disabled') {
          toast.warning(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedDisabled') })
        } else {
          toast.success(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedNote') })
        }
        onClose()
      },
      onError: fail,
    })
  }

  return (
    <Modal
      open
      presentation="auto"
      size="xl"
      sheetHeight="auto"
      onClose={() => !mutation.isPending && onClose()}
      title={t('giveLogin.title', { name })}
      description={[job, staff.role && teaches(staff.role) ? staff.title : undefined, t('giveLogin.noLoginYet')].filter(Boolean).join(' · ')}
      icon={<Avatar decorative name={name || '?'} size="lg" src={personPicture('staff', staff.staffId)} />}
      footer={<>
          <button type="button" className={cn(BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')} onClick={onClose} disabled={mutation.isPending}>{t('actions.cancel')}</button>
          <button type="button" className={cn(BTN, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]')} onClick={submit} disabled={mutation.isPending || placeholder}>{t('giveLogin.submit')}</button>
        </>}
    >
      <div className="flex flex-col gap-3.5">
      {alert}
      {placeholder && (
        <InlineAlert variant="warning">
          {t('giveLogin.placeholder', { name: staff.firstName })}{' '}
          <Link to="/staff/$staffId/edit" params={{ staffId: staff.staffId }} search={{}} className="font-semibold underline" onClick={onClose}>{t('giveLogin.placeholderEdit')}</Link>
        </InlineAlert>
      )}
      <Field label={t('giveLogin.emailLabel')} optionalText="" helperText={placeholder ? undefined : t('giveLogin.emailHint')} controlId="give-email">
        <Input id="give-email" value={shownEmail(staff.email) ?? t('changeEmail.placeholderAddress')} readOnly />
      </Field>
      {!placeholder && able.length > 0 && (
        <div className={cn('flex flex-col gap-2 rounded-xl px-3.5 py-3', 'bg-[rgb(var(--tint-soft)/0.45)]')}>
          <span className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('giveLogin.ableTo')}</span>
          <ul className="flex flex-col gap-2">
            {able.map((a) => (
              <li key={a} className="flex items-start gap-2 text-sm text-[rgb(var(--text-primary))]">
                <span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md', SOFT.success)} aria-hidden="true"><Check className="h-3.5 w-3.5" strokeWidth={2.5} /></span>
                {a}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!placeholder && (
        <div className="flex flex-col gap-1 rounded-xl border border-[rgb(var(--border-primary)/0.6)] px-3.5 py-3 text-sm">
          <b className="font-semibold text-[rgb(var(--text-primary))]">{t('giveLogin.getNow')}</b>
          <span className="font-medium text-[rgb(var(--text-primary))]">{school ? t('giveLogin.subjectAt', { school }) : t('giveLogin.subject')}</span>
          <span className="text-[rgb(var(--text-secondary))]">{t('giveLogin.linkNote')}</span>
        </div>
      )}
      </div>
    </Modal>
  )
}
