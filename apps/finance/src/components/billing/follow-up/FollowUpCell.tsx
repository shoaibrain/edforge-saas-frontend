/** A ranked row's priority, its top two reasons in plain words, and the promise state. The score is never shown. */
import type { MouseEvent } from 'react'
import type { StudentAccount } from '@edforge/types'
import { cn } from '@edforge/ui'
import { hasFollowUp, planChipState, priorityOf, promiseChipState, reasonWords, topReasons } from '../../../lib/follow-up'

type Translate = (key: string, options?: Record<string, unknown>) => string

const PRIORITY_TONE = {
  high: 'bg-[rgb(var(--state-danger-bg)/0.4)] text-[rgb(var(--state-danger-fg))]',
  medium: 'bg-[rgb(var(--state-warning-bg)/0.4)] text-[rgb(var(--state-warning-fg))]',
  low: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
} as const

export function FollowUpCell({ account, t, dayLabel }: { account: StudentAccount; t: Translate; dayLabel: (iso: string) => string }) {
  const priority = priorityOf(account.followUp)
  if (!priority || !hasFollowUp(account.followUp)) return <span className="text-[rgb(var(--text-tertiary))]">—</span>
  const promiseState = promiseChipState(account.promise)
  const planState = planChipState(account.instalmentPlan)
  const dated = account.promise ? { promisedDate: account.promise.promisedDate, dateLabel: dayLabel(account.promise.promisedDate) } : undefined
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', PRIORITY_TONE[priority === 'none' ? 'low' : priority])}>
          {t(`followUp.priority.${priority}`)}
        </span>
        {planState && (
          <span className="rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--text-secondary))]">
            {t(`followUp.planState.${planState}`)}
          </span>
        )}
        {promiseState && (
          <span className="rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--text-secondary))]">
            {t(`followUp.promiseState.${promiseState}`)}
          </span>
        )}
      </span>
      {topReasons(account.followUp, 2).map((r) => (
        <span key={r.code} className="text-xs text-[rgb(var(--text-secondary))]">
          {reasonWords(t, r, dated)}
        </span>
      ))}
    </span>
  )
}

export function FollowUpActions({
  name,
  t,
  onRemind,
  onPromise,
  onPlan,
  large = false,
}: {
  name: string
  t: Translate
  onRemind: () => void
  onPromise: () => void
  onPlan?: () => void
  /** Phone: 44 px targets that do not open the row under them. */
  large?: boolean
}) {
  const stop = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    fn()
  }
  const btn = cn(
    large ? 'min-h-11 min-w-11 px-4 text-sm' : 'min-h-10 px-3 text-sm',
    'rounded-lg border border-[rgb(var(--border-primary))] font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
  )
  return (
    <span className="flex flex-wrap justify-end gap-1.5">
      <button type="button" className={btn} aria-label={t('followUp.actions.remindFor', { name })} onClick={stop(onRemind)}>
        {t('followUp.actions.remind')}
      </button>
      <button type="button" className={btn} aria-label={t('followUp.actions.promiseFor', { name })} onClick={stop(onPromise)}>
        {t('followUp.actions.promise')}
      </button>
      {onPlan && (
        <button type="button" className={btn} aria-label={t('followUp.actions.planFor', { name })} onClick={stop(onPlan)}>
          {t('followUp.actions.plan')}
        </button>
      )}
    </span>
  )
}

/** Phone: Follow up first or everyone who owes, two 44 px buttons above the list. */
export function FollowUpViewToggle({ value, onChange, t }: { value: 'late' | 'owes'; onChange: (v: 'late' | 'owes') => void; t: Translate }) {
  const item = (id: 'late' | 'owes', label: string) => (
    <button
      type="button"
      aria-pressed={value === id}
      onClick={() => onChange(id)}
      className={cn(
        'min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
        value === id ? 'bg-[rgb(var(--tint))] text-[rgb(var(--text-on-accent))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
      )}
    >
      {label}
    </button>
  )
  return (
    <div role="group" aria-label={t('followUp.title')} className="flex gap-2">
      {item('late', t('followUp.title'))}
      {item('owes', t('followUp.everyoneOwing'))}
    </div>
  )
}
