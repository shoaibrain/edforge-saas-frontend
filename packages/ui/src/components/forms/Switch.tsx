import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../utils'
import { Field, useFieldContext, type FieldProps } from './Field'

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean
  onChange?: (checked: boolean) => void
  label?: ReactNode
  description?: ReactNode
  /**
   * @deprecated The kit draws one switch, 51 × 31 (shell kit.css .ae-sw), so this has no effect. It stays only
   * until BillDock and StaffFormPage are rebuilt on design 2; remove it with its last caller.
   */
  size?: 'sm' | 'md' | 'lg'
}


export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      className,
      checked = false,
      onChange,
      disabled,
      label,
      description,
      size,
      id,
      ...props
    },
    ref
  ) => {
    const field = useFieldContext()
    void size
    const generatedId = useId()
    const resolvedId = id ?? field?.controlId ?? `switch-${generatedId}`
    const resolvedDisabled = disabled ?? field?.disabled ?? false
    // A <label htmlFor> does not name a <button>, so name the switch via
    // aria-labelledby: its own visible label when present, otherwise the
    // surrounding Field's label.
    const ownLabelId = label ? `${resolvedId}-label` : undefined
    const descriptionId = description ? `${resolvedId}-description` : undefined
    const labelledBy = ownLabelId ?? field?.labelId
    const describedBy =
      [descriptionId, field?.describedBy].filter(Boolean).join(' ') || undefined

    return (
      <span className={cn('flex items-start gap-3', className)}>
        <button
          ref={ref}
          id={resolvedId}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          disabled={resolvedDisabled}
          onClick={() => onChange?.(!checked)}
          className="ef-switch"
          {...props}
        >
          <i aria-hidden="true" />
        </button>
        {label || description ? (
          <span className="min-w-0 flex-1">
            {label ? (
              <span id={ownLabelId} className="block text-sm font-medium text-[rgb(var(--text-primary))]">
                {label}
              </span>
            ) : null}
            {description ? (
              <span id={descriptionId} className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">
                {description}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
    )
  }
)

Switch.displayName = 'Switch'

export interface SwitchFieldProps extends Omit<FieldProps, 'children'> {
  switchProps: SwitchProps
}

export const SwitchField = forwardRef<HTMLButtonElement, SwitchFieldProps>(
  ({ switchProps, ...fieldProps }, ref) => (
    <Field {...fieldProps}>
      <Switch ref={ref} {...switchProps} />
    </Field>
  )
)

SwitchField.displayName = 'SwitchField'
