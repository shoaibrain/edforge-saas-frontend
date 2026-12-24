import { forwardRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../../utils'
import { Field, useFieldContext, type FieldProps } from './Field'

export interface SelectOption {
  value: string
  label: string
  description?: string
  disabled?: boolean
  icon?: ReactNode
}

const selectButtonVariants = cva(
  cn(
    'flex w-full items-center justify-between border bg-[rgb(var(--background-secondary))]',
    'text-left text-[rgb(var(--text-primary))]',
    'disabled:cursor-not-allowed disabled:opacity-60'
  ),
  {
    variants: {
      size: {
        sm: cn('min-h-8 phone:min-h-11 rounded-lg px-3 py-1.5 text-sm shadow-sm transition-colors duration-fast ease-standard hover:bg-[rgb(var(--background-tertiary))]', focusRing),
        // The kit's picker field (an .inp with a chevron): the field box, and in focus a 2px tint outline.
        md: cn(
          'min-h-10 touch:min-h-11 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm leading-5.5 touch:text-base touch:leading-5.5',
          'focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[rgb(var(--tint))]'
        ),
        lg: cn('min-h-12 rounded-xl px-4 py-3 text-base shadow-sm transition-colors duration-fast ease-standard hover:bg-[rgb(var(--background-tertiary))]', focusRing),
      },
      invalid: {
        true: 'border-[rgb(var(--state-danger-fg))]',
        false: 'border-[rgb(var(--border-primary))]',
      },
    },
    defaultVariants: {
      size: 'md',
      invalid: false,
    },
  }
)

/** Shown under an empty picker: where the missing options are made. */
export interface SelectEmptyAction {
  label: string
  onSelect: () => void
}

export interface SelectProps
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
  emptyAction?: SelectEmptyAction
  leadingIcon?: ReactNode
  /** Class for the select itself (width, height). */
  buttonClassName?: string
  'aria-label'?: string
}

interface SelectControlProps
  extends Pick<
      SelectProps,
      | 'options'
      | 'value'
      | 'onChange'
      | 'placeholder'
      | 'clearable'
      | 'loading'
      | 'emptyMessage'
      | 'emptyAction'
      | 'leadingIcon'
      | 'buttonClassName'
      | 'aria-label'
    >,
    VariantProps<typeof selectButtonVariants> {
  disabled?: boolean
  invalid?: boolean | null
  /** Class applied to the control wrapper (e.g. width) when used label-less. */
  className?: string
}

const SelectControl = forwardRef<HTMLSelectElement, SelectControlProps>(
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
      buttonClassName,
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
          // allow-native-form-control: the forms package's own Select; the browser's picker opens on every device (ruling 00:26)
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
            buttonClassName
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

SelectControl.displayName = 'SelectControl'

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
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
          <SelectControl ref={ref} disabled={disabled} invalid={Boolean(error)} {...props} />
        </Field>
      )
    }

    return (
      <SelectControl
        ref={ref}
        disabled={disabled}
        invalid={Boolean(error)}
        className={className}
        {...props}
      />
    )
  }
)

Select.displayName = 'Select'

export { SelectControl, selectButtonVariants }
