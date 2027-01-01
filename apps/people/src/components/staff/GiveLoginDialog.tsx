/**
 * Give a staff member a login, the approved sheet: the email they sign in
 * with, what they do here (from their job), what they will be able to open,
 * and Send invite. The send waits 6 seconds with Undo (R-18); a refusal
 * brings the sheet back with the reason. The server links the workspace's
 * account that has their email, or makes one and emails the invite. Callers
 * offer it to an organization admin only; the server refuses everyone else.
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { toast } from 'sonner'
import { useAcadFlag } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { isPlaceholderEmail, shownEmail } from '@edforge/types'
import { Link } from '@tanstack/react-router'
import { Drawer, InlineAlert, cn, useHigToast, useOnlineStatus } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useGiveLogin } from '../../hooks'
import { suggestedSignInRole, type PersonRow } from '../../lib/people'
import { useStaffRefusal } from './useStaffRefusal'
import { classNames } from '../add-staff/ClassesField'
import { staffRefusal } from '../../lib/staff-lifecycle'

const LABEL = 'text-sm font-semibold text-[rgb(var(--text-primary))]'
const BTN = 'inline-flex h-11 items-center justify-center rounded-xl md:h-10 px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export interface GiveLoginDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'email'> & Partial<Pick<StaffResponseDto, 'role' | 'title' | 'primarySchoolId' | 'photoUrl'>>
  /** The roster row, for the classrooms and students the login opens. */
  row?: Pick<PersonRow, 'teaching'>
  onClose: () => void
  /** The Undo window before anything is sent. */
  delayMs?: number
}

const SEND_DELAY_MS = 6000

/** No answer, or a gateway that gave up waiting: the invite may be on its way. */
const mayHaveSent = (error: unknown) => isUnansweredWrite(error) || [408, 502, 504].includes(readApiError(error).status ?? 0)

export function GiveLoginDialog(props: GiveLoginDialogProps) {
  return <GiveLoginSheet key={props.staff.staffId} {...props} />
}

function GiveLoginSheet({ staff, row, onClose, delayMs = SEND_DELAY_MS }: GiveLoginDialogProps) {
  const { t, i18n } = useTranslation('people')
  const mutation = useGiveLogin()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const name = `${staff.firstName} ${staff.lastSurname}`
  const n = (v: number) => localDigits(v, i18n.language)
  const classes = [...classNames(row?.teaching.classrooms ?? []).values()]
  const rooms = classes.length
  const students = row?.teaching.students ?? 0
  const role = staff.role ? suggestedSignInRole(staff.role) : undefined
  // Said only where staff can ask for leave themselves.
  const asksLeave = useAcadFlag('acadLeaveAsk')
  // A placeholder can't receive the invite; the server refuses it (400 EMAIL_NOT_DELIVERABLE).
  const placeholder = isPlaceholderEmail(staff.email)
  const able = [
    ...(rooms > 0 ? [t('giveLogin.able.classes', { classes: classes.join(t('addStaff.classes.and')) })] : []),
    ...(students > 0 ? [t('giveLogin.able.guardians', { n: n(students) })] : []),
    ...(rooms === 0 && role ? [t('giveLogin.able.signIn', { role: t(`lifecycle.schoolRole.${role}`, { defaultValue: role }) })] : []),
    ...(role && asksLeave ? [t('giveLogin.able.leave')] : []),
  ]

  // A principal or vice principal reads colleagues' confidential details; nobody else does.
  const leads = staff.role === 'principal' || staff.role === 'vice_principal'
  const online = useOnlineStatus()
  const showToast = useHigToast()
  const [waiting, setWaiting] = useState(false)
  const [lost, setLost] = useState(false)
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
        const unanswered = mayHaveSent(error)
        if (mounted.current) {
          if (unanswered) setLost(true)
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
    setWaiting(true)
    timer.current = setTimeout(send, delayMs)
    if (delayMs > 0) {
      showToast({
        message: t('giveLogin.sending', { name: staff.firstName }),
        duration: delayMs,
        onUndo: () => {
          clearTimeout(timer.current)
          setWaiting(false)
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
      footer={<div className="flex w-full flex-col gap-2">
          {!placeholder && <p className="text-xs text-[rgb(var(--text-secondary))]">{t('giveLogin.goesTo')} <b className="font-semibold text-[rgb(var(--text-primary))]">{email}</b> · {t('giveLogin.linkDays')}</p>}
          <button type="button" className={cn(BTN, 'w-full bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]')} onClick={submit} disabled={mutation.isPending || placeholder || !online}><Send className="mr-2 h-4 w-4" aria-hidden="true" />{t('giveLogin.submit')}</button>
        </div>}
    >
      <div className="flex flex-col gap-3.5">
      {!online && <InlineAlert variant="warning">{t('giveLogin.offline')}</InlineAlert>}
      {alert}
      {lost && <InlineAlert variant="warning">{t('giveLogin.unanswered', { name })}</InlineAlert>}
      {placeholder && (
        <InlineAlert variant="warning">
          {t('giveLogin.placeholder', { name: staff.firstName })}{' '}
          <Link to="/staff/$staffId/edit" params={{ staffId: staff.staffId }} search={{}} className="font-semibold underline" onClick={onClose}>{t('giveLogin.placeholderEdit')}</Link>
        </InlineAlert>
      )}
      <Field label={t('giveLogin.emailLabel')} optionalText="" helperText={placeholder ? undefined : t('giveLogin.emailHint')} controlId="give-email">
        <Input id="give-email" value={email} readOnly />
      </Field>
      {!placeholder && role && (
        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>{t('giveLogin.does')}</span>
          <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--tint-soft)/0.45)] px-3.5 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t(`lifecycle.schoolRole.${role}`, { defaultValue: role })} <span className="font-normal text-[rgb(var(--text-tertiary))]">· {t('giveLogin.fromJob')}</span></span>
              <span className="block text-sm text-[rgb(var(--text-secondary))]">{t(`giveLogin.roleSummary.${role}`, { defaultValue: '' })}</span>
            </span>
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--tint))]" aria-hidden="true" />
          </div>
        </div>
      )}
      {!placeholder && able.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>{t('giveLogin.ableTo')}</span>
          <ul className="list-disc pl-5 text-sm text-[rgb(var(--text-secondary))]">
            {able.map((a) => <li key={a}>{a}</li>)}
          </ul>
          {!leads && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('giveLogin.wontSee')}</p>}
        </div>
      )}
      </div>
    </Drawer>
  )
}
