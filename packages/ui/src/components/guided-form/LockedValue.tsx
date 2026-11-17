import { useId, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { Field } from '../forms/Field'

export interface LockedValueProps {
  label: ReactNode
  value: ReactNode
  /** Why it can't change, e.g. "Set when the classroom was created". */
  reason: ReactNode
  /** An icon shown before the value, e.g. a calendar for a year. */
  icon?: ReactNode
  id?: string
  className?: string
}

/**
 * LockedValue — a field that shows a value which can no longer change, with a
 * lock and the reason under it. The reason is the value's description, so a
 * screen reader hears why as well as what.
 */
export function LockedValue({ label, value, reason, icon, id, className }: LockedValueProps) {
  const generatedId = useId()
  const controlId = id ?? `locked-${generatedId}`
  return (
    <Field label={label} helperText={reason} optionalText={null} readOnly controlId={controlId} className={className}>
      <div
        id={controlId}
        role="textbox"
        aria-readonly="true"
        aria-labelledby={`${controlId}-label`}
        aria-describedby={`${controlId}-helper`}
        tabIndex={0}
        className={cn(
          'flex h-10 items-center gap-2 rounded-lg border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-tertiary))] px-3 text-sm text-[rgb(var(--text-primary))]',
          focusRing,
        )}
      >
        {icon ? (
          <span aria-hidden="true" className="flex text-[rgb(var(--text-tertiary))]">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <Lock className="h-3.5 w-3.5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </div>
    </Field>
  )
}
