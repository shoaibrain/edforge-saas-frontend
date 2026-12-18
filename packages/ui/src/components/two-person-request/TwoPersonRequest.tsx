import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Hourglass, LoaderCircle, Undo2, X, type LucideIcon } from 'lucide-react'
import { formatSchoolTime, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { cn, focusRing } from '../../utils'
import { Textarea } from '../forms/Textarea'

/**
 * Two-person request (owner's decision, 17 Dec): one person proposes, another
 * decides. Credit notes, refunds and voids (the accountant proposes, the
 * principal approves), payment plans, and leave (staff ask, the principal
 * decides) share this one shape.
 *
 * Authorization lives on the server. The kit renders the state the server
 * returns, including what this viewer may do (`viewerActions`); it never works
 * out who may approve from roles or names.
 */

export type TwoPersonRequestStatus = 'proposed' | 'approved' | 'declined' | 'withdrawn'

export type TwoPersonRequestAction = 'approve' | 'decline' | 'withdraw'

/** An Ed-Fi Staff member as the request names them. */
export interface RequestStaff {
  firstName: string
  /** The name as the school writes it: "Gita Adhikari". */
  fullName: string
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
  /** What the server lets this viewer do now. Empty means read only. */
  viewerActions: readonly TwoPersonRequestAction[]
}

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

type ButtonKind = 'filled' | 'gray' | 'danger-text'

const KIND: Record<ButtonKind, string> = {
  filled: 'bg-tint text-on-tint hover:bg-tint-pressed',
  gray: 'bg-background-tertiary text-text-primary hover:brightness-97',
  'danger-text': 'bg-transparent text-state-danger-fg hover:bg-state-danger-bg',
}

interface KitButtonProps {
  kind: ButtonKind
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

function KitButton({ kind, icon: Icon, busy, disabled, blocked, onClick, children, className, buttonRef, describedBy }: KitButtonProps) {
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
        'inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-base font-semibold',
        'transition-[background-color,transform] duration-150 active:scale-96 motion-reduce:transition-none motion-reduce:active:scale-100',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:active:scale-100',
        focusRing,
        KIND[kind],
        className,
      )}
    >
      {Shown ? (
        <span aria-hidden className={cn('inline-flex', busy && 'animate-spin motion-reduce:animate-none')}>
          <Shown className="size-5" />
        </span>
      ) : null}
      {children}
    </button>
  )
}

export interface TwoPersonRequestProps {
  request: TwoPersonRequestState
  /** The proposal in its real shape: the credit note's lines, the leave's days and classes. */
  children?: ReactNode
  /** The approve button names its result (P-9): "Approve 2 days", "Approve NPR 350 off". */
  approveLabel: string
  /** For the decider, what approving does: "Approving tells Anjali and the 2 cover teachers." */
  decisionSummary?: ReactNode
  onApprove?: () => void
  onDecline?: (reason: string) => void
  onWithdraw?: () => void
  /** The action the server is working on; its button shows busy and the others wait. */
  pending?: TwoPersonRequestAction | null
  /** What went wrong, in the app's words: "Couldn’t approve just now. Nothing changed." */
  error?: string | null
  className?: string
}

/**
 * The decision panel of a two-person request: the proposal, then who it waits
 * for, the decider's approve and turn down (with a reason), the proposer's
 * withdraw, and once decided, who asked and who decided, and when.
 */
export function TwoPersonRequest({
  request,
  children,
  approveLabel,
  decisionSummary,
  onApprove,
  onDecline,
  onWithdraw,
  pending = null,
  error = null,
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

  const can = (action: TwoPersonRequestAction) => request.viewerActions.includes(action)
  const open = request.status === 'proposed'
  const decides = open && (can('approve') || can('decline'))
  const busy = pending !== null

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

  let foot: ReactNode
  if (decides) {
    const trimmed = reason.trim()
    foot = (
      <AnimatePresence mode="wait" initial={false}>
        {declining ? (
          <motion.div key="decline" className="flex flex-col gap-2.5" {...fade}>
            <label htmlFor={reasonId} className="text-sm font-medium text-text-primary">
              {t('twoPerson.reasonLabel')}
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
              <KitButton kind="gray" className="flex-1" disabled={busy} onClick={goBack}>
                {t('twoPerson.goBack')}
              </KitButton>
              <KitButton
                kind="gray"
                className="flex-2 text-state-danger-fg"
                busy={pending === 'decline'}
                disabled={busy && pending !== 'decline'}
                blocked={!trimmed}
                describedBy={trimmed ? undefined : blockedId}
                onClick={() => onDecline?.(trimmed)}
              >
                {t('twoPerson.turnDownConfirm')}
              </KitButton>
            </div>
          </motion.div>
        ) : (
          <motion.div key="decide" className="flex flex-col gap-2.5" {...fade}>
            {decisionSummary ? <p className="m-0 text-sm leading-5 text-text-secondary [&_b]:font-semibold [&_b]:text-text-primary">{decisionSummary}</p> : null}
            {errorNote}
            <div className="flex gap-2">
              {can('decline') ? (
                <KitButton kind="gray" className="flex-1" buttonRef={turnDownRef} disabled={busy} onClick={() => setDeclining(true)}>
                  {t('twoPerson.turnDown')}
                </KitButton>
              ) : null}
              {can('approve') ? (
                <KitButton
                  kind="filled"
                  icon={Check}
                  className="flex-2"
                  busy={pending === 'approve'}
                  disabled={busy && pending !== 'approve'}
                  onClick={() => onApprove?.()}
                >
                  {approveLabel}
                </KitButton>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    )
  } else if (open) {
    foot = (
      <>
        <p className="m-0 text-sm leading-5 text-text-secondary">
          <Trans t={t} i18nKey="twoPerson.waiting" values={{ name: request.decider.firstName }} components={bold} />
        </p>
        {errorNote}
        {can('withdraw') ? (
          <KitButton kind="danger-text" busy={pending === 'withdraw'} disabled={busy && pending !== 'withdraw'} onClick={() => onWithdraw?.()}>
            {t('twoPerson.withdraw')}
          </KitButton>
        ) : null}
      </>
    )
  } else {
    const decidedKey = request.status === 'approved' ? 'approvedBy' : request.status === 'declined' ? 'declinedBy' : 'withdrawnBy'
    const decidedBy = request.decidedBy ?? (request.status === 'withdrawn' ? request.proposedBy : request.decider)
    foot = (
      <div className="flex flex-col gap-1 text-sm leading-5 text-text-secondary">
        <div className="flex items-start justify-between gap-3">
          <p className="m-0">
            <Trans t={t} i18nKey={`twoPerson.${decidedKey}`} values={{ name: decidedBy.fullName, when: when(request.decidedAt) }} components={bold} />
          </p>
          <TwoPersonRequestBadge status={request.status} />
        </div>
        {request.status === 'declined' && request.reason ? <p className="m-0 text-text-primary">{t('twoPerson.quoted', { text: request.reason })}</p> : null}
        <p className="m-0">
          <Trans t={t} i18nKey="twoPerson.askedBy" values={{ name: request.proposedBy.fullName, when: when(request.proposedAt) }} components={bold} />
        </p>
      </div>
    )
  }

  return (
    <section className={cn('flex flex-col', className)} aria-label={t('twoPerson.label')}>
      {children ? <div className="pb-4">{children}</div> : null}
      <div role="group" aria-label={t('twoPerson.decision')} className="flex flex-col gap-2.5 border-t border-separator pt-3" aria-live="polite">
        {foot}
      </div>
    </section>
  )
}

export interface TwoPersonProposeBarProps {
  /** Who decides. */
  decider: RequestStaff
  /** The button names the ask (P-9): "Ask Gita to approve NPR 350 off…", "Ask for 1 day off". */
  label: string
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
export function TwoPersonProposeBar({ decider, label, onPropose, summary, pending = false, blockedReason, error, className }: TwoPersonProposeBarProps) {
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
      <KitButton kind="filled" busy={pending} blocked={Boolean(blockedReason)} describedBy={blockedReason ? blockedId : undefined} onClick={onPropose}>
        {label}
      </KitButton>
    </div>
  )
}
