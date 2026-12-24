/**
 * NativeSelect: the browser's own select in the kit field (ruling 00:26 in RULINGS-build.md: date, time and
 * select pickers are the browser's own on every device, styled only by color-scheme, L-8). Design 2 pages use
 * this; the listbox Select stays only for the pages not yet rebuilt (scripts/guardrails: forms/legacy-select).
 */
import { forwardRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../../utils'
import { Field, useFieldContext, type FieldProps } from './Field'
import { selectButtonVariants, type SelectOption } from './Select'


export interface NativeSelectProps
  extends Omit<FieldProps, 'children' | 'controlId' | 'onChange'>,
    VariantProps<typeof selectButtonVariants> {
  controlId?: string
  options: readonly SelectOption[]
  value?: string | null
  onChange: (value: string | null) => void
  placeholder?: string
  clearable?: boolean
  loading?: boolean
  emptyMessage?: string
  emptyAction?: { label: string; onSelect: () => void }
  leadingIcon?: ReactNode
  /** Class for the select itself (width, height). */
  selectClassName?: string
  'aria-label'?: string
}

interface NativeSelectControlProps
  extends Pick<
      NativeSelectProps,
      | 'options'
      | 'value'
      | 'onChange'
      | 'placeholder'
      | 'clearable'
      | 'loading'
      | 'emptyMessage'
      | 'emptyAction'
      | 'leadingIcon'
      | 'selectClassName'
      | 'aria-label'
    >,
    VariantProps<typeof selectButtonVariants> {
  disabled?: boolean
  invalid?: boolean | null
  /** Class applied to the control wrapper (e.g. width) when used label-less. */
  className?: string
}

const NativeSelectControl = forwardRef<HTMLSelectElement, NativeSelectControlProps>(
  (
    {
      options,
      value = null,
      onChange,
      placeholder = 'Select an option',
      clearable = false,
      loading = false,
      emptyMessage = 'No options available.',
      emptyAction,
      disabled,
      invalid,
      size,
      leadingIcon,
      selectClassName,
      className,
      'aria-label': ariaLabel,
    },
    ref
  ) => {
    const field = useFieldContext()
    const selectedOption = options.find((option) => option.value === value)
    const resolvedDisabled = disabled ?? field?.disabled ?? false
    const resolvedInvalid = invalid ?? field?.invalid ?? false
    const resolvedSize = size ?? (field?.density === 'compact' ? 'sm' : 'md')
    const icon = selectedOption?.icon ?? leadingIcon
    const empty = !loading && options.length === 0

    return (
      <div className={cn('relative', className)}>
        {icon ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[rgb(var(--text-tertiary))]" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <select
          // allow-native-form-control: the forms package's own NativeSelect; the browser's picker opens on every device (ruling 00:26)
          ref={ref}
          id={field?.controlId}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : field?.labelId}
          aria-invalid={resolvedInvalid ? true : undefined}
          aria-describedby={field?.describedBy}
          aria-busy={loading || undefined}
          disabled={resolvedDisabled || loading || empty}
          value={selectedOption ? selectedOption.value : ''}
          onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
          className={cn(
            selectButtonVariants({ size: resolvedSize, invalid: resolvedInvalid }),
            'appearance-none pr-9',
            icon && 'pl-9',
            !selectedOption && 'text-[rgb(var(--text-tertiary))]',
            '[&>option]:text-[rgb(var(--text-primary))]',
            selectClassName
          )}
        >
          {loading ? (
            <option value="">Loading…</option>
          ) : empty ? (
            <option value="">{emptyMessage}</option>
          ) : (
            <option value="" disabled={!clearable}>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.description ? `${option.label}, ${option.description}` : option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--text-secondary))]"
          aria-hidden="true"
        />
        {emptyAction && empty ? (
          <button
            type="button"
            onClick={emptyAction.onSelect}
            className={cn(
              'mt-1.5 rounded text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline',
              focusRing
            )}
          >
            {emptyAction.label}
          </button>
        ) : null}
      </div>
    )
  }
)

NativeSelectControl.displayName = 'NativeSelectControl'

export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(
  (
    {
      label,
      helperText,
      error,
      required,
      optionalText,
      lockedReason,
      density,
      disabled,
      readOnly,
      className,
      controlId,
      ...props
    },
    ref
  ) => {
    if (label || helperText || error || lockedReason) {
      return (
        <Field
          label={label}
          helperText={helperText}
          error={error}
          required={required}
          optionalText={optionalText}
          lockedReason={lockedReason}
          controlId={controlId}
          density={density}
          disabled={disabled}
          readOnly={readOnly}
          className={className}
        >
          <NativeSelectControl ref={ref} disabled={disabled} invalid={Boolean(error)} {...props} />
        </Field>
      )
    }

    return (
      <NativeSelectControl
        ref={ref}
        disabled={disabled}
        invalid={Boolean(error)}
        className={className}
        {...props}
      />
    )
  }
)

NativeSelect.displayName = 'NativeSelect'

export { NativeSelectControl }
