/**
 * The centred confirmation every lifecycle step, delete, publish and discard
 * uses (canvas `ap-sheet` + `ex-checks`): an `alertdialog` with a title, the
 * consequence in plain words, the checks that apply, and two equal buttons.
 * Focus is trapped while open and returns to the opener when it closes.
 *
 * `presentation="auto"` (as Modal's, S13-10) makes it a bottom sheet on phones
 * and the centred dialog from 768 px (#717 F0b; `"sheet"` is the older name): the
 * checks list and two equal buttons at the bottom. `"alert"` (the default)
 * keeps the centred alertdialog everywhere, for a rare irreversible action.
 *
 * Without `onConfirm` there is one button, "Close", for a step that can't be
 * taken ("This leave is already approved"). `tone="neutral"` gives two equal
 * grey buttons, neither filled nor red.
 *
 * `tier` 2 and 3 are the confirm tiers (canvas ConfirmPattern, DeskRoomDelete):
 * a red alert with what changes (`impact`), an inline `fix`, an amber
 * `caution`, and for tier 3 the `confirmText` typed before the button wakes.
 * Tiers are an alert from 768 px and a bottom sheet on phones; Cancel takes
 * focus and Return never presses the red button. Tier 1 asks nothing: see
 * `useConfirm`.
 */
import { Fragment, useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle, Description, Transition, TransitionChild } from '@headlessui/react'
import { Trans, useTranslation } from 'react-i18next'
import { AlertTriangle, CircleAlert, Loader2, Lock, Trash2, type LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { Sheet } from '../Sheet'
import { CheckList, type CheckItem, type CheckStatus } from '../guided-form/CheckList'
import { Input } from '../forms/Input'
import { CRAYON_SURFACE, type CrayonHue } from '../hig/tones'

export type ConfirmImpactTone = CrayonHue | 'success'

/** One row of what changes: "6 timetable periods follow it", with its detail. */
export interface ConfirmImpactItem {
  id: string
  icon: LucideIcon
  tone?: ConfirmImpactTone
  /** The count and what it counts, in bold. */
  title: ReactNode
  detail?: ReactNode
  /** A control inside the row, e.g. the new room's picker. */
  control?: ReactNode
}

export interface ConfirmFix {
  /** e.g. "Clear it from those dates". */
  label: string
  onFix: () => void
  busy?: boolean
  disabled?: boolean
}

interface ConfirmSheetBase {
  open: boolean
  title: string
  body?: ReactNode
  checks?: CheckItem[]
  checksLabel?: string
  checkStatusLabels?: Record<CheckStatus, string>
  /** @default "Cancel" in the reader's language, "Close" without `onConfirm` */
  cancelLabel?: string
  tone?: 'primary' | 'danger' | 'neutral'
  busy?: boolean
  /** Shown under the body while the step runs, e.g. "Publishing cards 12 of 32…". */
  progress?: ReactNode
  /** A failure or partial result that keeps the sheet open. */
  error?: ReactNode
  confirmDisabled?: boolean
  onCancel: () => void
  /** `sheet`: a bottom sheet on phones. `alert`: the centred alertdialog everywhere. @default 'alert' */
  presentation?: 'auto' | 'sheet' | 'alert'
  /** A confirm tier: always red, an alert from 768 px and a bottom sheet on phones. */
  tier?: 2 | 3
  impact?: ConfirmImpactItem[]
  fix?: ConfirmFix
  /** The amber line, e.g. "Room 203 disappears from room pickers." */
  caution?: ReactNode
  /** Tier 3: typed (any case, trimmed) before the red button wakes. */
  confirmText?: string
  /** The icon over the title. @default Trash2 at tier 2, Lock at tier 3 */
  icon?: LucideIcon
}

/** Without `onConfirm` the sheet only tells, with one button; with it, the button needs its words. */
export type ConfirmSheetProps = ConfirmSheetBase & ({ onConfirm: () => void; confirmLabel: string } | { onConfirm?: undefined; confirmLabel?: string })

const BTN = 'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50'

/** The box's buttons, the kit's own. Grey unless the step is the page's one main action or destroys something. */
const BOX_BTN = 'ef-btn h-auto whitespace-normal py-1.5 touch:min-h-11 touch:text-base touch:leading-[1.4]'
const BOX_TONE = {
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:brightness-[.97] dark:bg-[color-mix(in_srgb,rgb(var(--text-primary))_14%,transparent)]',
  danger: 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))]',
  primary: 'filled',
}

export function ConfirmSheet(props: ConfirmSheetProps) {
  if (props.tier) return <TieredConfirm {...props} tier={props.tier} />
  return <PlainConfirm {...props} />
}

function PlainConfirm({ open, title, body, checks, checksLabel, checkStatusLabels, confirmLabel, cancelLabel, tone = 'primary', busy, progress, error, confirmDisabled, onConfirm, onCancel, presentation = 'alert' }: ConfirmSheetProps) {
  const isPhone = useIsPhone()
  const { t } = useTranslation('common')
  cancelLabel ??= onConfirm ? t('cancel', { defaultValue: 'Cancel' }) : t('close', { defaultValue: 'Close' })

  if ((presentation === 'auto' || presentation === 'sheet') && isPhone) {
    const grey = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]'
    const details = (
      <>
        {checks && checks.length > 0 && <CheckList className="text-left" items={checks} label={checksLabel ?? title} statusLabels={checkStatusLabels} />}
        {progress && (
          <p role="status" className="text-sm font-medium text-[rgb(var(--text-primary))]">
            {progress}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-left text-sm text-[rgb(var(--state-danger-fg))]">
            {error}
          </p>
        )}
      </>
    )
    const buttons = (
      <div className={cn('grid w-full gap-2', onConfirm && 'grid-cols-2')}>
        <button type="button" className={cn(BTN, focusRing, tone === 'neutral' || !onConfirm ? grey : 'border border-[rgb(var(--border-primary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')} onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        {onConfirm && <button
          type="button"
          className={cn(
            BTN,
            focusRing,
            tone === 'neutral'
              ? grey
              : tone === 'danger'
                ? 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))]'
                : 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]',
          )}
          onClick={onConfirm}
          disabled={busy || confirmDisabled}
          aria-busy={busy || undefined}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </button>}
      </div>
    )

    return (
      <Sheet open={open} onClose={onCancel} title={title} height="auto" closeDisabled={busy} showCloseButton={false} footer={buttons}>
        <div className="flex flex-col gap-3.5">
          <div className="text-sm text-[rgb(var(--text-secondary))]">{body}</div>
          {details}
        </div>
      </Sheet>
    )
  }

  return (
    <Transition show={open} as={Fragment}>
      <Dialog role="alertdialog" onClose={() => !busy && onCancel()} className="fixed inset-0 z-50">
        <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-exit duration-fast" leaveFrom="opacity-100" leaveTo="opacity-0">
          <div className="ef-sheet-scrim" aria-hidden="true" />
        </TransitionChild>
        <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-5">
          <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-exit duration-fast" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
            <DialogPanel className="m-auto w-full max-w-95 rounded-2xl bg-[rgb(var(--background-elevated))] p-5 shadow-modal">
              <DialogTitle className="m-0 mb-1.5 font-[family-name:var(--font-display)] text-xl font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{title}</DialogTitle>
              <Description as="div" className="mb-4.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))] [&_b]:font-semibold [&_b]:text-[rgb(var(--text-primary))]">
                {body}
              </Description>
              {checks && checks.length > 0 && <CheckList className="mb-3.5" items={checks} label={checksLabel ?? title} statusLabels={checkStatusLabels} />}
              {progress && (
                <p role="status" className="m-0 mb-3.5 text-sm font-medium text-[rgb(var(--text-primary))]">
                  {progress}
                </p>
              )}
              {error && (
                <div role="alert" className="mb-3.5 flex items-start gap-1.5 text-sm leading-[1.55] text-[rgb(var(--state-danger-fg))] [&_b]:font-bold">
                  <CircleAlert aria-hidden="true" className="mt-px size-4.5 flex-none stroke-[1.75]" />
                  <div className="min-w-0">{error}</div>
                </div>
              )}
              <div className="flex flex-wrap gap-2.5 [&_.ef-btn]:flex-auto">
                <button type="button" className={cn(BOX_BTN, BOX_TONE.neutral, focusRing)} onClick={onCancel} disabled={busy}>
                  {cancelLabel}
                </button>
                {onConfirm && (
                  <button type="button" className={cn(BOX_BTN, BOX_TONE[tone], focusRing)} onClick={onConfirm} disabled={busy || confirmDisabled} aria-busy={busy || undefined}>
                    {busy && <span aria-hidden="true" className="ef-spin" />}
                    {confirmLabel}
                  </button>
                )}
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  )
}

const IMPACT_SURFACE: Record<ConfirmImpactTone, string> = {
  ...CRAYON_SURFACE,
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
}

const matches = (typed: string, expected: string) => typed.trim().toLocaleLowerCase() === expected.trim().toLocaleLowerCase()

const stopReturn = (e: KeyboardEvent<HTMLButtonElement>) => {
  if (e.key === 'Enter') e.preventDefault()
}

function TieredConfirm({ open, title, body, checks, checksLabel, checkStatusLabels, confirmLabel, cancelLabel, busy, progress, error, confirmDisabled, onConfirm, onCancel, tier, impact, fix, caution, confirmText, icon }: ConfirmSheetProps & { tier: 2 | 3 }) {
  const isPhone = useIsPhone()
  const { t } = useTranslation('common')
  const typeId = useId()
  const [typed, setTyped] = useState('')
  useEffect(() => {
    if (!open) setTyped('')
  }, [open])
  const Icon = icon ?? (tier === 3 ? Lock : Trash2)
  const needsText = tier === 3 && !!confirmText
  const locked = busy || confirmDisabled || (needsText && !matches(typed, confirmText))

  const hero = (size: 'lg' | 'sm') => (
    <span aria-hidden="true" className={cn('grid flex-none place-items-center rounded-full bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]', size === 'lg' ? 'h-14 w-14' : 'h-10 w-10')}>
      <Icon className={size === 'lg' ? 'h-7 w-7' : 'h-5 w-5'} />
    </span>
  )

  const content = (
    <>
      {impact && impact.length > 0 && (
        <ul className="flex flex-col text-left">
          {impact.map(({ id, icon: RowIcon, tone = 'blue', title: rowTitle, detail, control }) => (
            <li key={id} className="flex items-start gap-2.5 border-t border-[rgb(var(--border-secondary))] py-2.5">
              <span aria-hidden="true" className={cn('grid h-7 w-7 flex-none place-items-center rounded-lg', IMPACT_SURFACE[tone])}>
                <RowIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">
                <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{rowTitle}</span>
                {detail}
                {control && <span className="mt-1.5 block">{control}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {fix && (
        <button
          type="button"
          onClick={fix.onFix}
          disabled={busy || fix.busy || fix.disabled}
          aria-busy={fix.busy || undefined}
          className={cn('inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-[rgb(var(--border-primary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] disabled:cursor-not-allowed disabled:opacity-50', focusRing)}
        >
          {fix.busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {fix.label}
        </button>
      )}
      {checks && checks.length > 0 && <CheckList className="text-left" items={checks} label={checksLabel ?? title} statusLabels={checkStatusLabels} />}
      {caution && (
        <p className="flex items-center gap-2 rounded-[10px] bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-left text-xs leading-4 text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
          <span>{caution}</span>
        </p>
      )}
      {needsText && (
        <div className="flex flex-col gap-1 text-left">
          <label htmlFor={typeId} className="text-xs font-semibold text-[rgb(var(--text-secondary))]">
            <Trans t={t} i18nKey="pageKit.confirm.typeToConfirm" values={{ text: confirmText }} components={{ b: <b className="text-[rgb(var(--text-primary))]" /> }} defaults="Type <b>{{text}}</b> to confirm" />
          </label>
          <Input
            id={typeId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={busy}
            className="font-semibold"
          />
        </div>
      )}
      {progress && (
        <p role="status" className="text-sm font-medium text-[rgb(var(--text-primary))]">
          {progress}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-left text-sm text-[rgb(var(--state-danger-fg))]">
          {error}
        </p>
      )}
    </>
  )

  const cancel = (
    <button type="button" data-autofocus className={cn(BTN, focusRing, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]')} onClick={onCancel} disabled={busy}>
      {cancelLabel ?? t('cancel', { defaultValue: 'Cancel' })}
    </button>
  )
  const confirm = onConfirm && (
    <button
      type="button"
      className={cn(BTN, focusRing, 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))]')}
      onClick={onConfirm}
      onKeyDown={stopReturn}
      disabled={locked}
      aria-busy={busy || undefined}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : tier === 2 && <Icon className="h-4 w-4" aria-hidden="true" />}
      {confirmLabel}
    </button>
  )

  if (isPhone) {
    return (
      <Sheet
        open={open}
        onClose={onCancel}
        role="alertdialog"
        title={title}
        icon={hero('sm')}
        height="auto"
        closeDisabled={busy}
        showCloseButton={false}
        footer={
          <div className="flex w-full flex-col gap-2">
            {confirm}
            {cancel}
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          {body && (
            <Description as="div" className="text-sm text-[rgb(var(--text-secondary))]">
              {body}
            </Description>
          )}
          {content}
        </div>
      </Sheet>
    )
  }

  return (
    <Transition show={open} as={Fragment}>
      <Dialog role="alertdialog" onClose={() => !busy && onCancel()} className="relative z-50">
        <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-exit duration-fast" leaveFrom="opacity-100" leaveTo="opacity-0">
          <div className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.38)] backdrop-blur-[2px]" aria-hidden="true" />
        </TransitionChild>
        <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
          <TransitionChild as={Fragment} enter="ease-enter duration-base" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-exit duration-fast" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
            <DialogPanel className="w-full max-w-md overflow-hidden rounded-[20px] bg-[rgb(var(--background-secondary))] shadow-modal">
              <div className="flex flex-col items-center gap-2.5 px-6 pb-1.5 pt-[22px] text-center">
                {hero('lg')}
                <DialogTitle className="text-xl font-bold tracking-[-0.01em] text-[rgb(var(--text-primary))]">{title}</DialogTitle>
                {body && (
                  <Description as="div" className="text-sm leading-5 text-[rgb(var(--text-secondary))]">
                    {body}
                  </Description>
                )}
              </div>
              <div className="flex flex-col gap-2.5 px-6 pt-1.5">{content}</div>
              <div className="flex gap-2.5 px-6 pb-[22px] pt-[18px]">
                {cancel}
                {confirm}
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  )
}
