import type { ReactNode } from 'react'
import { AlertTriangle, Check, Circle, X } from 'lucide-react'
import { cn } from '../../utils'

export type CheckStatus = 'ok' | 'warn' | 'error' | 'pending'

export interface CheckItem {
  id: string
  status: CheckStatus
  label: ReactNode
}

export interface CheckListProps {
  items: CheckItem[]
  /** Accessible name of the list, e.g. "Checks". */
  label: string
  /** The word each status reads as; colour and icon shape are never the only cue. */
  statusLabels?: Record<CheckStatus, string>
  className?: string
}

const DEFAULT_STATUS_LABELS: Record<CheckStatus, string> = {
  ok: 'Passed',
  warn: 'Warning',
  error: 'Needs a fix',
  pending: 'Not checked yet',
}

const ICON: Record<CheckStatus, { icon: typeof Check; cls: string }> = {
  ok: { icon: Check, cls: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' },
  warn: { icon: AlertTriangle, cls: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' },
  error: { icon: X, cls: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' },
  pending: { icon: Circle, cls: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
}

const TEXT: Record<CheckStatus, string> = {
  ok: 'text-[rgb(var(--text-secondary))]',
  warn: 'text-[rgb(var(--text-secondary))]',
  error: 'text-[rgb(var(--state-danger-fg))]',
  pending: 'text-[rgb(var(--text-tertiary))]',
}

/**
 * CheckList — the rule checks in a summary rail: one row per rule, each with
 * an icon and a status word, so a check reads the same in colour, shape and
 * to a screen reader.
 */
export function CheckList({ items, label, statusLabels = DEFAULT_STATUS_LABELS, className }: CheckListProps) {
  return (
    <ul aria-label={label} className={cn('flex flex-col gap-2.5', className)}>
      {items.map((item) => {
        const { icon: Icon, cls } = ICON[item.status]
        return (
          <li key={item.id} data-status={item.status} className={cn('flex items-start gap-2.5 text-sm', TEXT[item.status])}>
            <span aria-hidden="true" className={cn('mt-0.5 grid h-4.5 w-4.5 flex-none place-items-center rounded-full', cls)}>
              <Icon className="h-3 w-3" strokeWidth={2.5} />
            </span>
            <span className="min-w-0">
              <span className="sr-only">{statusLabels[item.status]}: </span>
              {item.label}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
