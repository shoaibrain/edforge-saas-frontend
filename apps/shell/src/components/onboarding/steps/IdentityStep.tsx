/* eslint-disable edforge-design-system/no-arbitrary-tailwind-values -- allow-arbitrary-spacing: fixed px so only the text grows at large text sizes */
/**
 * Step 1: Identity — Name + avatar display
 */

import { useState } from 'react'
import { extractApiErrorMessage } from '@edforge/api-client'
import { Field, Input, Stack } from '@edforge/ui'
import type { AxiosError } from '@edforge/api-client'
import { useShell } from '../../../lib/shell-context'
import { usersService } from '../../../services/users.service'
import type { OnboardingStepProps } from '../onboarding.types'

interface ValidationError {
  path: string[]
  message: string
  code?: string
}

export function IdentityStep({ data, setData, onNext, onSkip }: OnboardingStepProps) {
  const { user } = useShell()
  const nameParts = (user?.name || '').split(' ')
  const [firstName, setFirstName] = useState(data.firstName || nameParts[0] || '')
  const [lastName, setLastName] = useState(data.lastName || nameParts.slice(1).join(' ') || '')
  const [displayName, setDisplayName] = useState(data.displayName || user?.displayName || '')
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)

  const initials = [firstName, lastName]
    .map((n) => n.charAt(0).toUpperCase())
    .filter(Boolean)
    .join('')

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const handleContinue = async () => {
    if (!user?.id) return

    // Client-side validation
    const errors: Record<string, string> = {}
    if (firstName.trim().length < 1) errors.firstName = 'First name is required'
    if (lastName.trim().length < 2) errors.lastName = 'Last name must be at least 2 characters'
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setGeneralError(null)
      return
    }

    setSaving(true)
    setFieldErrors({})
    setGeneralError(null)
    try {
      await usersService.updateUser(user.id, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: displayName.trim() || undefined,
      })
      setData((prev) => ({
        ...prev,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: displayName.trim(),
      }))
      onNext()
    } catch (err) {
      const axiosErr = err as AxiosError<{ errors?: ValidationError[] }>
      const apiErrors = axiosErr?.response?.data?.errors
      if (apiErrors?.length) {
        const mapped: Record<string, string> = {}
        for (const e of apiErrors) {
          const field = e.path?.[0]
          if (field) mapped[field] = e.message
        }
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped)
        } else {
          setGeneralError(extractApiErrorMessage(err))
        }
      } else {
        setGeneralError(extractApiErrorMessage(err))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-[rgb(var(--background-secondary))] rounded-2xl p-[36px] break-words border border-[rgb(var(--border-primary))]">
      <h2 className="text-xl font-bold text-[rgb(var(--text-primary))] mb-1">Your Profile</h2>
      <p className="text-sm text-[rgb(var(--text-secondary))] mb-8">Your name, as others at the school see it.</p>

      {/* Avatar */}
      <div className="flex flex-col items-center mb-8">
        <div className="w-20 h-20 rounded-full bg-[rgb(var(--tint))]/20 border-2 border-[rgb(var(--border-primary))] flex items-center justify-center">
          <span className="text-2xl font-bold text-[rgb(var(--action-secondary-fg))] ">
            {initials || '?'}
          </span>
        </div>
      </div>

      {/* Fields */}
      <Stack space="md" className="mb-8">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(6rem,100%),1fr))] gap-[16px]">
          <Field label="First Name" optionalText={null} error={fieldErrors.firstName}>
            <Input
              type="text"
              value={firstName}
              onChange={(e) => { setFirstName(e.target.value); clearFieldError('firstName') }}
              placeholder="First name"
            />
          </Field>
          <Field label="Last Name" optionalText={null} error={fieldErrors.lastName}>
            <Input
              type="text"
              value={lastName}
              onChange={(e) => { setLastName(e.target.value); clearFieldError('lastName') }}
              placeholder="Last name"
            />
          </Field>
        </div>
        <Field label="Display Name">
          <Input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Sam"
          />
        </Field>
      </Stack>

      {generalError && (
        <p className="text-xs text-[rgb(var(--state-danger-fg))] mb-4">{generalError}</p>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-[12px] [&>:last-child]:ms-auto">
        <button
          onClick={onSkip}
          className="text-sm text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-secondary))] transition-colors"
        >
          Skip for now
        </button>
        <button
          onClick={handleContinue}
          disabled={saving}
          className="px-[24px] py-2.5 rounded-full bg-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-hover))]  dark: text-[rgb(var(--on-tint))] font-semibold text-sm transition-all disabled:opacity-50 active:scale-[0.98]"
        >
          {saving ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </div>
  )
}
