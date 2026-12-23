import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type InputHTMLAttributes,
  type MutableRefObject,
  type ReactNode,
} from 'react'
import { Check, Minus } from 'lucide-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../../utils'
import { Field, useFieldContext, type FieldProps } from './Field'

const checkboxBoxVariants = cva(
  cn(
    'relative inline-flex shrink-0 items-center justify-center',
    'disabled:cursor-not-allowed disabled:opacity-60',
    focusRing
  ),
  {
    variants: {
      size: {
        sm: 'h-4 w-4 rounded-md border-2 transition-colors duration-fast ease-standard',
        // The kit's check box (modules/finance .f-chk): 22px, 26px on touch, a 1.5px line, radius-xs,
        // and no fade: it flips at once.
        md: 'size-[22px] touch:size-[26px] rounded-[var(--radius-xs)] border-[1.5px]',
        lg: 'h-6 w-6 rounded-md border-2 transition-colors duration-fast ease-standard',
      },
      checked: {
        true: 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]',
        false: 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-transparent peer-hover:border-[rgb(var(--border-focus))]',
      },
      invalid: {
        true: 'border-[rgb(var(--state-danger-border))]',
        false: '',
      },
    },
    compoundVariants: [{ size: 'md', checked: false, class: 'bg-transparent' }],
    defaultVariants: {
      size: 'md',
      checked: false,
      invalid: false,
    },
  }
)

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type' | 'checked'>,
    VariantProps<typeof checkboxBoxVariants> {
  label?: ReactNode
  description?: ReactNode
  indeterminate?: boolean
  checked?: boolean
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      size,
      checked,
      defaultChecked,
      disabled,
      invalid,
      id,
      label,
      description,
      indeterminate = false,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref
  ) => {
    const field = useFieldContext()
    const generatedId = useId()
    const resolvedId = id ?? field?.controlId ?? `checkbox-${generatedId}`
    const descriptionId = description ? `${resolvedId}-description` : undefined
    const resolvedDisabled = disabled ?? field?.disabled ?? false
    const resolvedInvalid = invalid ?? field?.invalid ?? false
    const resolvedChecked = Boolean(checked ?? defaultChecked)
    const describedBy = [ariaDescribedBy, field?.describedBy, descriptionId].filter(Boolean).join(' ') || undefined
    const iconSize = size === 'sm' ? 'h-3 w-3' : size === 'lg' ? 'h-4 w-4' : 'size-[15px]'
    const iconStroke = size === 'sm' || size === 'lg' ? undefined : 2.6
    // A checkbox with no label of its own (a list row's, a list's "select all") has only its box to hit,
    // so on touch (HQ QA P1-8) the transparent input grows to 44 × 44 around it; the box looks the same.
    const standalone = !label && !description

    // `indeterminate` is a DOM property, not an HTML attribute — React won't set
    // it from JSX. Mirror it onto the underlying input so native + AT semantics
    // (the browser derives aria-checked="mixed" from this) are correct.
    const innerRef = useRef<HTMLInputElement | null>(null)
    const setRefs = (node: HTMLInputElement | null) => {
      innerRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) (ref as MutableRefObject<HTMLInputElement | null>).current = node
    }
    useEffect(() => {
      if (innerRef.current) innerRef.current.indeterminate = indeterminate
    }, [indeterminate])

    return (
      <span className={cn('flex items-start gap-3', className)}>
        <span className="relative mt-0.5 inline-flex">
          <input
            // allow-native-form-control: this is the forms package's own Checkbox; the box beside it is the look
            ref={setRefs}
            id={resolvedId}
            type="checkbox"
            checked={checked}
            defaultChecked={defaultChecked}
            disabled={resolvedDisabled}
            aria-invalid={ariaInvalid ?? (resolvedInvalid ? true : undefined)}
            aria-describedby={describedBy}
            className={cn(
              'peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed',
              standalone && 'touch:inset-auto touch:left-1/2 touch:top-1/2 touch:h-11 touch:w-11 touch:-translate-x-1/2 touch:-translate-y-1/2',
            )}
            {...props}
          />
          {/* The box is positioned, so it paints over the transparent input; it
              must let the pointer through or clicks on the square do nothing. */}
          <span
            aria-hidden="true"
            className={cn(
              checkboxBoxVariants({
                size,
                checked: resolvedChecked || indeterminate,
                invalid: resolvedInvalid,
              }),
              'pointer-events-none',
              'peer-checked:border-[rgb(var(--action-primary-bg))] peer-checked:bg-[rgb(var(--action-primary-bg))] peer-checked:text-[rgb(var(--action-primary-fg))]',
              'peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[rgb(var(--border-focus))] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[rgb(var(--background-primary))]'
            )}
          >
            {indeterminate ? <Minus className={iconSize} strokeWidth={iconStroke} /> : <Check className={iconSize} strokeWidth={iconStroke} />}
          </span>
        </span>
        {label || description ? (
          <span className="min-w-0 flex-1">
            {label ? (
              <label htmlFor={resolvedId} className="block cursor-pointer text-sm font-medium text-[rgb(var(--text-primary))]">
                {label}
              </label>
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

Checkbox.displayName = 'Checkbox'

export interface CheckboxFieldProps extends Omit<FieldProps, 'children'> {
  checkboxProps?: CheckboxProps
}

export const CheckboxField = forwardRef<HTMLInputElement, CheckboxFieldProps>(
  ({ checkboxProps, ...fieldProps }, ref) => (
    <Field {...fieldProps}>
      <Checkbox ref={ref} {...checkboxProps} />
    </Field>
  )
)

CheckboxField.displayName = 'CheckboxField'

export { checkboxBoxVariants }
