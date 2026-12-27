/**
 * Plain controls: the forms package's own text input, checkbox and textarea with no
 * border, fill or shadow, for a kit that draws its field itself (the table
 * toolbar's search, the table's row-select box). They keep what Input and
 * Checkbox give a control: the Field's id, description and invalid state,
 * and a checkbox's mixed state. The caller's classes are the whole look.
 */
import { forwardRef, useEffect, useRef, type InputHTMLAttributes, type MutableRefObject, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '../../utils'
import { useFieldContext } from './Field'

export type PlainInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  type?: 'text' | 'search' | 'email' | 'tel' | 'url' | 'number' | 'password' | 'date' | 'time'
}

export const PlainInput = forwardRef<HTMLInputElement, PlainInputProps>(function PlainInput(
  { id, disabled, className, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, type = 'text', ...props },
  ref,
) {
  const field = useFieldContext()
  const describedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined
  return (
    // allow-native-form-control: this is the forms package's own bare input; the kit that uses it draws the field
    <input
      ref={ref}
      type={type}
      id={id ?? field?.controlId}
      disabled={disabled ?? field?.disabled}
      aria-describedby={describedBy}
      aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
      className={cn('min-w-0 border-0 bg-transparent outline-none', className)}
      {...props}
    />
  )
})

export type PlainCheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  /** Some but not all: the browser reads it as aria-checked="mixed". */
  indeterminate?: boolean
}

export const PlainCheckbox = forwardRef<HTMLInputElement, PlainCheckboxProps>(function PlainCheckbox(
  { id, disabled, className, indeterminate = false, 'aria-describedby': ariaDescribedBy, ...props },
  ref,
) {
  const field = useFieldContext()
  const inner = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = indeterminate
  }, [indeterminate])
  const describedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined
  return (
    // allow-native-form-control: this is the forms package's own bare checkbox; the kit that uses it draws the box
    <input
      ref={(el) => {
        inner.current = el
        if (typeof ref === 'function') ref(el)
        else if (ref) (ref as MutableRefObject<HTMLInputElement | null>).current = el
      }}
      type="checkbox"
      id={id ?? field?.controlId}
      disabled={disabled ?? field?.disabled}
      aria-describedby={describedBy}
      className={cn('m-0 cursor-pointer appearance-none', className)}
      {...props}
    />
  )
})

export type PlainSelectProps = SelectHTMLAttributes<HTMLSelectElement>

/** The browser's own picker of one from a few (ruling 24 Dec 00:26). */
export const PlainSelect = forwardRef<HTMLSelectElement, PlainSelectProps>(function PlainSelect(
  { id, disabled, className, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, children, ...props },
  ref,
) {
  const field = useFieldContext()
  const describedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined
  return (
    <select
      // allow-native-form-control: this is the forms package's own bare select; the kit that uses it draws the field
      ref={ref}
      id={id ?? field?.controlId}
      disabled={disabled ?? field?.disabled}
      aria-describedby={describedBy}
      aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
      className={cn('min-w-0 appearance-none border-0 bg-transparent outline-none', className)}
      {...props}
    >
      {children}
    </select>
  )
})

export type PlainTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>

export const PlainTextarea = forwardRef<HTMLTextAreaElement, PlainTextareaProps>(function PlainTextarea(
  { id, disabled, className, 'aria-describedby': ariaDescribedBy, 'aria-invalid': ariaInvalid, ...props },
  ref,
) {
  const field = useFieldContext()
  const describedBy = [ariaDescribedBy, field?.describedBy].filter(Boolean).join(' ') || undefined
  return (
    // allow-native-form-control: this is the forms package's own bare textarea; the kit that uses it draws the field
    <textarea
      ref={ref}
      id={id ?? field?.controlId}
      disabled={disabled ?? field?.disabled}
      aria-describedby={describedBy}
      aria-invalid={ariaInvalid ?? (field?.invalid ? true : undefined)}
      className={cn('min-w-0 resize-none border-0 bg-transparent outline-none', className)}
      {...props}
    />
  )
})
