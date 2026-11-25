/**
 * Text field for the sign-in and password-reset forms.
 *
 * Same markup as @edforge/forms' TextField, built on @edforge/ui/forms and
 * react-hook-form directly: @edforge/forms is shared through Module Federation
 * as one package, so importing it here put about 1.9 MB of enrollment and
 * guardian forms on the sign-in page's critical path.
 */

import type { ReactNode } from 'react'
import { useFormContext } from 'react-hook-form'
import { AlertCircle } from 'lucide-react'
import { Field, Input } from '@edforge/ui/forms'

interface AuthTextFieldProps {
  name: string
  label: string
  type?: 'text' | 'email' | 'password'
  placeholder?: string
  autoComplete?: string
  autoFocus?: boolean
  inputMode?: 'text' | 'numeric' | 'email'
  maxLength?: number
  inputClassName?: string
  disabled?: boolean
  suffix?: ReactNode
}

export function AuthTextField({
  name,
  label,
  type = 'text',
  placeholder,
  autoComplete,
  autoFocus,
  inputMode,
  maxLength,
  inputClassName,
  disabled = false,
  suffix,
}: AuthTextFieldProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext()
  const message = errors[name]?.message as string | undefined

  return (
    <Field label={label} controlId={name} optionalText={null} error={message} disabled={disabled}>
      <Input
        {...register(name)}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        inputMode={inputMode}
        maxLength={maxLength}
        disabled={disabled}
        className={inputClassName}
        suffix={
          suffix || message ? (
            <>
              {suffix}
              {message ? <AlertCircle className="h-4 w-4 text-[rgb(var(--state-danger-fg))]" /> : null}
            </>
          ) : undefined
        }
      />
    </Field>
  )
}
