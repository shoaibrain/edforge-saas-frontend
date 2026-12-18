import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Hourglass, LoaderCircle, Undo2, X, type LucideIcon } from 'lucide-react'
import type { GlobalRole, SchoolRole } from '@aibrains/shared-types'
import { formatSchoolTime, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { cn, focusRing } from '../../utils'
import { Textarea } from '../forms/Textarea'
import { resolveViewerIsProposer } from './adapters'

/**
 * Two-person request (owner's decision, 17 Dec): one person proposes, another
 * decides. Credit notes, refunds and voids (the accountant proposes, the
 * principal approves), payment plans, leave (staff ask, the principal decides)
 * and a change to an approved mark share this one shape.
 *
 * Authorization lives on the server. The kit renders the state the server
 * returns, including what this viewer may do (`viewerActions`, derived with the
 * adapters from the API's own fields); it never works out who may approve from
 * roles or names. Approve and decline show only when the viewer is known not
 * to have proposed the request, and withdraw only when they are known to have
 * (see `resolveViewerIsProposer`); when the kit can't tell, none of them show.
 */

export type TwoPersonRequestStatus = 'proposed' | 'approved' | 'declined' | 'withdrawn'

export type TwoPersonRequestAction = 'approve' | 'decline' | 'withdraw'

/** The role the server names a person by (`SchoolRole`, or `TenantAdmin`). */
export type RequestStaffRole = SchoolRole | GlobalRole

/**
 * Which kind of id a person's id is. The kit compares two ids only when both
 * name the same space; ids from different spaces never match and never differ.
 *
 * - `user`: the services' user id (`RequestContext.userId`: the token's
 *   `custom:edforgeUserId`, else its `sub`). Finance approvals' `requestedBy`
 *   (a refund's requester, an agreement's creator) is this id.
 * - `staff`: an Ed-Fi Staff record's id: a leave request's `staffId`, an inbox
 *   item's `staffLeave.staffId`.
 * - `cognito-sub`: the token's `sub` as the shell holds it (`storageOwner().userId`,
 *   the auth store's `user.id`). It equals the `user` id only for a person who
 *   never moved user pool, so it is its own space and matches nothing the API sends.
 */
export type RequestIdSpace = 'user' | 'staff' | 'cognito-sub'

/** A person's id and the space it belongs to. */
export interface RequestPersonId {
  id: string
  idSpace: RequestIdSpace
}

/** An Ed-Fi Staff member as the request names them. */
export interface RequestStaff {
  /** The server's id for the person; compared only with a viewer id of the same `idSpace`. */
  id?: string
  idSpace?: RequestIdSpace
  firstName: string
  /** The name as the school writes it: "Gita Adhikari". */
  fullName: string
  /** Their role, when the server gives it: "Waiting for Bishnu Prasad Gautam, the principal, to decide." */
  role?: RequestStaffRole
}

/** The request as the server returns it. */
export interface TwoPersonRequestState {
  status: TwoPersonRequestStatus
  proposedBy: RequestStaff
  /** ISO timestamp. */
  proposedAt: string
  /** Who decides. */
  decider: RequestStaff
  decidedBy?: RequestStaff
  decidedAt?: string
  /** Why it was turned down. */
  reason?: string
  /**
   * The server's own word, when it gives one, on whether the signed-in person proposed this
   * request. `true` always hides approve and decline, whatever the ids say.
   */
  viewerIsProposer?: boolean
  /** What the server lets this viewer do now. Empty means read only. */
  viewerActions: readonly TwoPersonRequestAction[]
}

const ROLE_WORDS = ['TenantAdmin', 'Principal', 'VicePrincipal', 'Accountant', 'Teacher'] as const
type RoleWord = (typeof ROLE_WORDS)[number]
const hasRoleWord = (role: RequestStaffRole | undefined): role is RoleWord => (ROLE_WORDS as readonly string[]).includes(role ?? '')

const BADGE: Record<TwoPersonRequestStatus, { icon: LucideIcon; tone: string }> = {
  proposed: { icon: Hourglass, tone: 'bg-state-warning-bg text-state-warning-fg' },
  approved: { icon: Check, tone: 'bg-state-success-bg text-state-success-fg' },
  declined: { icon: X, tone: 'bg-background-tertiary text-text-primary' },
  withdrawn: { icon: Undo2, tone: 'bg-background-tertiary text-text-primary' },
}

/** The status word with its symbol, for a request in a list (never colour alone). */
export function TwoPersonRequestBadge({ status, className }: { status: TwoPersonRequestStatus; className?: string }) {
  const { t } = useTranslation('common')
  const { icon: Icon, tone } = BADGE[status]
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md pl-1.5 pr-2 text-xs font-semibold', tone, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={2.25} />
      {t(`twoPerson.badge.${status}`)}
    </span>
  )
}

function useWhen() {
  const { format } = useSchoolDate()
  const settings = useSchoolSettings()
  const { t, i18n } = useTranslation('common')
  return (iso: string | undefined) =>
    iso
      ? t('twoPerson.when', {
          date: format(iso, 'monthDay'),
          time: formatSchoolTime(iso, { timeZone: settings?.timezone, language: i18n.language }),
        })
      : ''
}

const bold = { b: <b className="font-semibold text-text-primary" /> }

type ButtonKind = 'filled' | 'gray' | 'plain' | 'danger-text'

const KIND: Record<ButtonKind, string> = {
  filled: 'bg-tint text-on-tint hover:bg-tint-pressed',
  gray: 'bg-background-tertiary text-text-primary hover:brightness-97',
  plain: 'bg-transparent text-tint hover:bg-tint-soft hover:text-tint-ink',
  'danger-text': 'bg-transparent text-state-danger-fg hover:bg-state-danger-bg',
}

/** `panel`: a decision panel's foot (48px, full width). `inline`: buttons in a card or sheet (40px, their own width). */
type ButtonSize = 'panel' | 'inline'

const SIZE: Record<ButtonSize, string> = {
  panel: 'min-h-12 px-4 text-base',
  inline: 'min-h-10 px-4 text-sm',
}

interface KitButtonProps {
  kind: ButtonKind
  size: ButtonSize
  icon?: LucideIcon
  busy?: boolean
  disabled?: boolean
  blocked?: boolean
  onClick: () => void
  children: ReactNode
  className?: string
  buttonRef?: Ref<HTMLButtonElement>
  describedBy?: string
}

function KitButton({ kind, size, icon: Icon, busy, disabled, blocked, onClick, children, className, buttonRef, describedBy }: KitButtonProps) {
  const Shown = busy ? LoaderCircle : Icon
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => {
        if (!blocked && !busy) onClick()
      }}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-disabled={blocked || undefined}
      aria-describedby={describedBy}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold',
        'transition-[background-color,color,transform] duration-150 active:scale-96 motion-reduce:transition-none motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:active:scale-100',
        focusRing,
        SIZE[size],
        KIND[kind],
        className,
      )}
    >
      {Shown ? (
        <span aria-hidden className={cn('inline-flex', busy && 'animate-spin motion-reduce:animate-none')}>
          <Shown className={size === 'panel' ? 'size-5' : 'size-4'} />
        </span>
      ) : null}
      {children}
    </button>
  )
}

type DecidedKind = 'approved' | 'declined' | 'withdrawn' | 'asked'

/** "Approved by Gita Adhikari · Dec 18, 11:25 AM", with only the parts the server sent: never a stray "·". */
function ByLine({ kind, person, when }: { kind: DecidedKind; person?: RequestStaff; when: string }) {
  const { t } = useTranslation('common')
  const base = `twoPerson.by.${kind}`
  if (person && when) return <Trans t={t} i18nKey={`${base}.nameWhen`} values={{ name: person.fullName, when }} components={bold} />
  if (person) return <Trans t={t} i18nKey={`${base}.name`} values={{ name: person.fullName }} components={bold} />
  if (when) return <>{t(`${base}.when`, { when })}</>
  return null
}

export interface TwoPersonRequestProps {
  request: TwoPersonRequestState
  /**
   * The signed-in person's id and its space. Compared with `proposedBy` only when
   * both name the same `idSpace`; with no comparable id and no `viewerIsProposer`
   * from the server, approve, decline and withdraw never show.
   */
  viewer?: RequestPersonId | null
  /** The proposal in its real shape: the credit note's lines, the leave's days and classes. */
  children?: ReactNode
  /**
   * `panel` (default): the decision panel's foot, as People decide-leave draws it: a line above the
   * line, turn down (gray) beside a wider approve. `inline`: inside a card or sheet, as Finance's
   * statement and Academics' change-a-mark draw it: approve first, then a plain decline.
   */
  layout?: 'panel' | 'inline'
  /** The approve button names its result (P-9): "Approve 2 days", "Approve NPR 350 off", "Approve 46". */
  approveLabel: string
  /** The check symbol before the approve label. Off for "Approve 46" (change a mark). */
  approveIcon?: boolean
  /** The flow's own word: "Turn down" (leave, the default), "Decline" (credit note), "Decline with a note" (a mark). */
  declineLabel?: string
  /** Defaults to gray in a panel and plain inline, as the screens draw them. */
  declineStyle?: 'gray' | 'plain'
  /** The button that sends the decline once a reason is written. */
  declineConfirmLabel?: string
  /** The reason field's label. */
  reasonLabel?: string
  /** The flow's own word: "Withdraw" (default). */
  withdrawLabel?: string
  /** Plain (default, Finance statement) or red text. */
  withdrawStyle?: 'plain' | 'danger-text'
  /** For the decider, what approving does: "Approving tells Anjali and the 2 cover teachers." */
  decisionSummary?: ReactNode
  /** Replaces "Waiting for … to decide." for a viewer who does not decide: "You proposed it today at 10:12 AM." */
  waitingSummary?: ReactNode
  onApprove?: () => void
  onDecline?: (reason: string) => void
  onWithdraw?: () => void
  /** The action the server is working on; its button shows busy and the others wait. */
  pending?: TwoPersonRequestAction | null
  /** What went wrong, in the app's words: "Couldn’t approve just now. Nothing changed." */
  error?: string | null
  /** The id of the heading that names this request ("A credit note waits for you"); makes it a named region. */
  labelledBy?: string
  className?: string
}

/**
 * The decision part of a two-person request: the proposal, then who it waits
 * for, the decider's approve and decline (with a reason), the proposer's
 * withdraw, and once decided, who asked and who decided, and when.
 */
export function TwoPersonRequest({
  request,
  viewer,
  children,
  layout = 'panel',
  approveLabel,
  approveIcon = true,
  declineLabel,
  declineStyle,
  declineConfirmLabel,
  reasonLabel,
  withdrawLabel,
  withdrawStyle = 'plain',
  decisionSummary,
  waitingSummary,
  onApprove,
  onDecline,
  onWithdraw,
  pending = null,
  error = null,
  labelledBy,
  className,
}: TwoPersonRequestProps) {
  const { t } = useTranslation('common')
  const when = useWhen()
  const reduce = useReducedMotion()
  const reasonId = useId()
  const helpId = useId()
  const blockedId = useId()
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const returnFocus = useRef(false)
  const focusReason = useCallback((el: HTMLTextAreaElement | null) => el?.focus(), [])
  const turnDownRef = useCallback((el: HTMLButtonElement | null) => {
    if (el && returnFocus.current) {
      returnFocus.current = false
      el.focus()
    }
  }, [])

  const Root = labelledBy ? 'section' : 'div'
  const inline = layout === 'inline'
  const size: ButtonSize = inline ? 'inline' : 'panel'
  const open = request.status === 'proposed'
  const isProposer = resolveViewerIsProposer(request, viewer)
  const mayDecide = isProposer === false
  const can = (action: TwoPersonRequestAction) => request.viewerActions.includes(action)
  const canApprove = open && mayDecide && can('approve')
  const canDecline = open && mayDecide && can('decline')
  const decides = canApprove || canDecline
  const busy = pending !== null
  const summaryClass = cn('m-0 text-text-secondary [&_b]:font-semibold [&_b]:text-text-primary', inline ? 'text-phone-footnote leading-4.5' : 'text-sm leading-5')
  const rowClass = inline ? 'flex flex-wrap items-center gap-2 pt-1' : 'flex gap-2'

  useEffect(() => {
    if (!open) setDeclining(false)
  }, [open])

  const goBack = () => {
    returnFocus.current = true
    setDeclining(false)
  }

  const errorNote = error ? (
    <p role="alert" className="m-0 rounded-lg bg-state-danger-bg px-3 py-2 text-sm text-state-danger-fg">
      {error}
    </p>
  ) : null

  const fade = reduce
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } } }
    : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: 0.2, ease: [0.2, 0, 0, 1] } }

  const approveButton = canApprove ? (
    <KitButton
      kind="filled"
      size={size}
      icon={approveIcon ? Check : undefined}
      className={inline ? undefined : 'flex-2'}
      busy={pending === 'approve'}
      disabled={busy && pending !== 'approve'}
      onClick={() => onApprove?.()}
    >
      {approveLabel}
    </KitButton>
  ) : null
  const declineButton = canDecline ? (
    <KitButton
      kind={declineStyle ?? (inline ? 'plain' : 'gray')}
      size={size}
      className={inline ? undefined : 'flex-1'}
      buttonRef={turnDownRef}
      disabled={busy}
      onClick={() => setDeclining(true)}
    >
      {declineLabel ?? t('twoPerson.turnDown')}
    </KitButton>
  ) : null

  let foot: ReactNode
  if (decides) {
    const trimmed = reason.trim()
    foot = (
      <AnimatePresence mode="wait" initial={false}>
        {declining ? (
          <motion.div key="decline" className="flex flex-col gap-2.5" {...fade}>
            <label htmlFor={reasonId} className="text-sm font-medium text-text-primary">
              {reasonLabel ?? t('twoPerson.reasonLabel')}
            </label>
            <Textarea
              id={reasonId}
              ref={focusReason}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  goBack()
                }
              }}
              aria-describedby={helpId}
              resize="none"
            />
            <p id={helpId} className="m-0 text-sm text-text-secondary">
              {t('twoPerson.reasonHelp', { first: request.proposedBy.firstName })}
            </p>
            {errorNote}
            {trimmed ? null : (
              <p id={blockedId} className="m-0 text-sm text-text-secondary">
                {t('twoPerson.reasonNeeded')}
              </p>
            )}
            <div className="flex gap-2">
              <KitButton kind="gray" size={size} className="flex-1" disabled={busy} onClick={goBack}>
                {t('twoPerson.goBack')}
              </KitButton>
              <KitButton
                kind="gray"
                size={size}
                className="flex-2 text-state-danger-fg"
                busy={pending === 'decline'}
                disabled={busy && pending !== 'decline'}
                blocked={!trimmed}
                describedBy={trimmed ? undefined : blockedId}
                onClick={() => onDecline?.(trimmed)}
              >
                {declineConfirmLabel ?? t('twoPerson.turnDownConfirm')}
              </KitButton>
            </div>
          </motion.div>
        ) : (
          <motion.div key="decide" className={cn('flex flex-col', inline ? 'gap-3' : 'gap-2.5')} {...fade}>
            {decisionSummary ? <p className={summaryClass}>{decisionSummary}</p> : null}
            {errorNote}
            <div className={rowClass}>
              {inline ? (
                <>
                  {approveButton}
                  {declineButton}
                </>
              ) : (
                <>
                  {declineButton}
                  {approveButton}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    )
  } else if (open) {
    const { decider } = request
    foot = (
      <div className={cn('flex flex-col', inline ? 'gap-3' : 'gap-2.5')}>
        <p className={summaryClass}>
          {waitingSummary ??
            (hasRoleWord(decider.role) ? (
              <Trans t={t} i18nKey="twoPerson.waitingRole" values={{ name: decider.fullName, role: t(`twoPerson.role.${decider.role}`) }} components={bold} />
            ) : (
              <Trans t={t} i18nKey="twoPerson.waiting" values={{ name: decider.fullName }} components={bold} />
            ))}
        </p>
        {errorNote}
        {isProposer === true && can('withdraw') ? (
          <div className={rowClass}>
            <KitButton
              kind={withdrawStyle}
              size={size}
              className={inline ? undefined : 'flex-1'}
              busy={pending === 'withdraw'}
              disabled={busy && pending !== 'withdraw'}
              onClick={() => onWithdraw?.()}
            >
              {withdrawLabel ?? t('twoPerson.withdraw')}
            </KitButton>
          </div>
        ) : null}
      </div>
    )
  } else {
    const decided: DecidedKind = request.status === 'approved' ? 'approved' : request.status === 'declined' ? 'declined' : 'withdrawn'
    const decidedWhen = when(request.decidedAt)
    foot = (
      <div className="flex flex-col gap-1 text-sm leading-5 text-text-secondary">
        <div className="flex items-start justify-between gap-3">
          {request.decidedBy || decidedWhen ? (
            <p className="m-0">
              <ByLine kind={decided} person={request.decidedBy} when={decidedWhen} />
            </p>
          ) : null}
          <TwoPersonRequestBadge status={request.status} className="ml-auto" />
        </div>
        {request.status === 'declined' && request.reason ? <p className="m-0 text-text-primary">{t('twoPerson.quoted', { text: request.reason })}</p> : null}
        <p className="m-0">
          <ByLine kind="asked" person={request.proposedBy} when={when(request.proposedAt)} />
        </p>
      </div>
    )
  }

  return (
    <Root className={cn('flex flex-col', className)} aria-labelledby={labelledBy}>
      {children ? <div className={inline ? 'pb-1' : 'pb-4'}>{children}</div> : null}
      <div
        role="group"
        aria-label={t('twoPerson.decision')}
        className={cn('flex flex-col gap-2.5', inline ? 'pt-0' : 'border-t border-separator pt-3')}
        aria-live="polite"
      >
        {foot}
      </div>
    </Root>
  )
}

export interface TwoPersonProposeBarProps {
  /** Who decides. */
  decider: RequestStaff
  /** The button names the ask (P-9): "Ask Gita to approve NPR 350 off…", "Ask for 1 day off". */
  label: string
  /**
   * The flow's button: gray for a credit note or a refund (Finance credit-note, refund), filled for a
   * payment plan or a leave ask (Finance payment-plan, People ask-for-leave).
   */
  kind: 'filled' | 'gray'
  onPropose: () => void
  /** Overrides the default line ("Goes to Gita Adhikari. Nothing changes until Gita approves."). */
  summary?: ReactNode
  pending?: boolean
  /** Why the ask can't go yet; the button stays focusable and says so (never a silent grey button). */
  blockedReason?: string | null
  error?: string | null
  className?: string
}

/** The proposer's side: who the ask goes to, and the one button that sends it. */
export function TwoPersonProposeBar({ decider, label, kind, onPropose, summary, pending = false, blockedReason, error, className }: TwoPersonProposeBarProps) {
  const { t } = useTranslation('common')
  const blockedId = useId()
  return (
    <div className={cn('flex flex-col gap-2.5 border-t border-separator pt-3', className)}>
      <p className="m-0 text-sm leading-5 text-text-secondary [&_b]:font-semibold [&_b]:text-text-primary">
        {blockedReason ? (
          <span id={blockedId}>{blockedReason}</span>
        ) : (
          (summary ?? <Trans t={t} i18nKey="twoPerson.goesTo" values={{ name: decider.fullName, first: decider.firstName }} components={bold} />)
        )}
      </p>
      {error ? (
        <p role="alert" className="m-0 rounded-lg bg-state-danger-bg px-3 py-2 text-sm text-state-danger-fg">
          {error}
        </p>
      ) : null}
      <KitButton kind={kind} size="panel" busy={pending} blocked={Boolean(blockedReason)} describedBy={blockedReason ? blockedId : undefined} onClick={onPropose}>
        {label}
      </KitButton>
    </div>
  )
}
