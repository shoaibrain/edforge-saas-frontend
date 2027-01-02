/**
 * Give a staff member a login, the approved sheet: the email they sign in
 * with, what they do here (the role the server gives their current job, shown
 * as text: the account call takes none), what they will be able to open, and
 * Send invite. The send waits 6 seconds with Undo (R-18); a refusal
 * brings the sheet back with the reason. The server links the workspace's
 * account that has their email, or makes one and emails the invite. Callers
 * offer it to an organization admin only; the server refuses everyone else.
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { isPlaceholderEmail, shownEmail } from '@edforge/types'
import { Link } from '@tanstack/react-router'
import { Drawer, ErrorState, InlineAlert, OfflineBanner, useHigToast, useOnlineStatus } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useFeature } from '@edforge/api-client/features'
import { useGiveLogin, useStaffAssignments } from '../../hooks'
import { classesOf, type PersonRow } from '../../lib/people'
import { loginRole } from '../../lib/people/login-role'
import { useStaffRefusal } from './useStaffRefusal'
import { staffRefusal } from '../../lib/staff-lifecycle'

const SEND = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-0 bg-[rgb(var(--tint))] px-4 text-base font-semibold leading-5.5 text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export interface GiveLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email'> & Partial<Pick<StaffResponseDto, 'gender' | 'schoolAssignments'>>
  /** The roster row, for the classes the login opens. */
  row?: Pick<PersonRow, 'teaching'>
  /** Their classes ("12 B"), where the caller has them without a row. */
  classes?: string[]
  onClose: () => void
  /** True while the Undo window runs, false when it is called off or refused. */
  onSending?: (sending: boolean) => void
  /** The Undo window before anything is sent. */
  delayMs?: number
}

const SEND_DELAY_MS = 6000

/** No answer, or a gateway that gave up waiting: the invite may be on its way. */
const mayHaveSent = (error: unknown) => isUnansweredWrite(error) || [408, 502, 504].includes(readApiError(error).status ?? 0)

export function GiveLoginDialog(props: GiveLoginDialogProps) {
  return <GiveLoginSheet key={props.staff.staffId} {...props} />
}

function GiveLoginSheet({ staff, row, classes, onClose, onSending, delayMs = SEND_DELAY_MS }: GiveLoginDialogProps) {
  const { t, i18n } = useTranslation('people')
  const mutation = useGiveLogin()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const name = `${staff.firstName} ${staff.lastSurname}`
  const context = staff.gender
  const assignments = useStaffAssignments(staff.staffId)
  const role = assignments.data ? loginRole(assignments.data, staff.schoolAssignments) : undefined
  const roleName = role ? t(`giveLogin.roleName.${role}`, { defaultValue: t(`lifecycle.schoolRole.${role}`, { defaultValue: role }) }) : ''
  const asksForLeave = useFeature('acadStaffSelfLeave')
  // A placeholder can't receive the invite; the server refuses it (400 EMAIL_NOT_DELIVERABLE).
  const placeholder = isPlaceholderEmail(staff.email)
  const taught = (classes ?? (row ? classesOf(row) : [])).map((c) => localDigits(c, i18n.language))
  const and = t('staffProfile.and')
  const listed = taught.length < 2 ? taught[0] : `${taught.slice(0, -1).join(', ')} ${and} ${taught.at(-1)}`
  const able = role
    ? [
        ...(role === 'Teacher' && listed ? [t('giveLogin.able.classes', { classes: listed })] : []),
        ...(role === 'Teacher' ? [t('giveLogin.able.guardians')] : [t('giveLogin.able.signIn', { role: roleName })]),
        ...(asksForLeave ? [t('giveLogin.able.leave', { context })] : []),
      ]
    : []
  // A principal or vice principal reads colleagues' confidential details; nobody else does.
  const leads = role === 'Principal' || role === 'VicePrincipal'
  const online = useOnlineStatus()
  const showToast = useHigToast()
  const [waiting, setWaiting] = useState(false)
  const [lost, setLost] = useState(false)
  const [inUse, setInUse] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  // Closing the tab inside the Undo window would drop the invite without a word.
  useEffect(() => {
    if (!waiting) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [waiting])

  const send = () => {
    // Offline by now: nothing is sent and nothing is left queued to send itself later.
    if (!navigator.onLine) {
      setWaiting(false)
      onSending?.(false)
      if (!mounted.current) toast.error(t('giveLogin.failed', { name }))
      return
    }
    mutation.mutateAsync(staff.staffId).then(
      ({ outcome, accessStatus }) => {
        if (outcome === 'created') {
          toast.success(t('giveLogin.done.created', { name }), { description: t('giveLogin.done.createdNote', { email: shownEmail(staff.email) ?? '' }) })
        } else if (accessStatus === 'disabled') {
          toast.warning(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedDisabled') })
        } else {
          toast.success(t('giveLogin.done.linked', { name }), { description: t('giveLogin.done.linkedNote') })
        }
        onClose()
      },
      (error: unknown) => {
        setWaiting(false)
        onSending?.(false)
        const unanswered = mayHaveSent(error)
        if (mounted.current) {
          if (unanswered) setLost(true)
          // The address is the thing to change, so the refusal stands under it.
          else if (readApiError(error).code === 'EMAIL_IN_USE') setInUse(true)
          else fail(error)
        } else {
          toast.error(unanswered ? t('giveLogin.unanswered', { name }) : (staffRefusal(error, t, staff.firstName)?.text ?? t('giveLogin.failed', { name })))
        }
      },
    )
  }

  const submit = () => {
    clear()
    setLost(false)
    setInUse(false)
    setWaiting(true)
    onSending?.(true)
    timer.current = setTimeout(send, delayMs)
    if (delayMs > 0) {
      showToast({
        message: t('giveLogin.sending', { name: staff.firstName }),
        duration: delayMs,
        onUndo: () => {
          clearTimeout(timer.current)
          setWaiting(false)
          onSending?.(false)
        },
      })
    }
  }

  const email = shownEmail(staff.email) ?? t('changeEmail.placeholderAddress')
  return (
    <Drawer
      open={!waiting}
      presentation="auto"
      sheetHeight="auto"
      onClose={() => !mutation.isPending && onClose()}
      title={t('giveLogin.title', { name: staff.firstName })}
      closeLabel={t('giveLogin.close')}
      footer={<div className="flex w-full flex-col gap-2.5">
          {!placeholder && <p className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">{t('giveLogin.goesTo')} <b className="font-semibold text-[rgb(var(--text-primary))]">{email}</b> · {t('giveLogin.linkDays')}</p>}
          <button type="button" className={SEND} onClick={submit} disabled={mutation.isPending || placeholder || !online || !role}><Send aria-hidden="true" className="size-5" />{t('giveLogin.submit')}</button>
        </div>}
    >
      <div className="flex flex-col gap-3.5">
      <OfflineBanner message={t('giveLogin.offline')} className="m-0" />
      {alert}
      {lost && <InlineAlert variant="warning">{t('giveLogin.unanswered', { name })}</InlineAlert>}
      {assignments.isError && <ErrorState size="inline" onRetry={() => void assignments.refetch()} />}
      {!placeholder && assignments.data && !role && <InlineAlert variant="warning">{t('giveLogin.noJob', { name: staff.firstName })}</InlineAlert>}
      {placeholder && (
        <InlineAlert variant="warning">
          {t('giveLogin.placeholder', { name: staff.firstName })}{' '}
          <Link to="/staff/$staffId/edit" params={{ staffId: staff.staffId }} search={{}} className="font-semibold underline" onClick={onClose}>{t('giveLogin.placeholderEdit')}</Link>
        </InlineAlert>
      )}
      <Field label={t('giveLogin.emailLabel', { context })} optionalText="" helperText={placeholder ? undefined : t('giveLogin.emailHint', { context })} error={inUse ? t('giveLogin.inUse', { context }) : undefined} controlId="give-email">
        <Input id="give-email" value={email} readOnly />
      </Field>
      {!placeholder && role && (
        <div>
          <span className="ef-fld-label">{t('giveLogin.does', { context })}</span>
          {/* The role of the job, as text where the drawing has a picker: the account call takes no role (#1126). */}
          <p data-login-role className="m-0 mt-1.5">
            <span className="block text-[15px] font-medium leading-5.5 text-[rgb(var(--text-primary))]">{roleName} <span className="text-[13px] font-normal text-[rgb(var(--text-tertiary))]">· {t('giveLogin.fromJob', { context })}</span></span>
            <span className="block text-[13px] leading-4.5 text-[rgb(var(--text-secondary))]">{t(`giveLogin.roleSummary.${role}`, { defaultValue: '' })}</span>
          </p>
        </div>
      )}
      {!placeholder && able.length > 0 && (
        <div>
          <span className="ef-fld-label">{t('giveLogin.ableTo', { context })}</span>
          <ul className="m-0 mt-1.5 list-disc pl-5 text-sm leading-5.5 text-[rgb(var(--text-primary))]">
            {able.map((a) => <li key={a}>{a}</li>)}
          </ul>
          {!leads && <p className="ef-fhelp">{t('giveLogin.wontSee', { context })}</p>}
        </div>
      )}
      </div>
    </Drawer>
  )
}
