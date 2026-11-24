/**
 * CreateUserModal Component
 *
 * Modal for creating a new user.
 * Form fields, validation, and submit logic unchanged.
 * The avatar behaviour (generated once the account exists) is explained in an info strip.
 */

import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { FormProvider } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { UserPlus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { createUserSchema, type CreateUserDto } from '@aibrains/shared-types'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { Modal, ModalFooter, Button } from '../ui'
import { TextField, SelectField } from '@edforge/forms'
import { peopleService, parseApiError } from '../../services/people.service'

export interface CreateUserModalProps {
  open: boolean
  onClose: () => void
}

// ============================================================================
// AVATAR PREVIEW HELPERS
// ============================================================================

const PLACEHOLDER_COLORS = [
  ['#D85A30', '#EF9F27'],
  ['#1D9E75', '#378ADD'],
  ['#7F77DD', '#378ADD'],
  ['#E24B4A', '#EF9F27'],
]

function getAvatarGradient(firstLetter: string): string[] {
  if (!firstLetter) return ['#4a5068', '#2a3045']
  const idx = firstLetter.toUpperCase().charCodeAt(0) % PLACEHOLDER_COLORS.length
  return PLACEHOLDER_COLORS[idx]
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function CreateUserModal({ open, onClose }: CreateUserModalProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const [idempotency] = useState(() => new IdempotencyKeys())

  const methods = useForm<CreateUserDto>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      email: '',
      firstName: '',
      lastName: '',
      phone: '',
      globalRole: 'TenantUser',
    },
  })

  const {
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { isSubmitting },
  } = methods

  const firstName = watch('firstName')
  const avatarColors = useMemo(
    () => getAvatarGradient(firstName?.[0] || ''),
    [firstName],
  )

  useEffect(() => {
    if (!open) reset()
  }, [open, reset])

  const createMutation = useMutation({
    mutationFn: (data: CreateUserDto) => peopleService.createUser(data, { idempotencyKey: idempotency.keyFor(data) }),
    onSuccess: (_user, data) => {
      idempotency.settle(data)
      toast.success(t('quickAdd.toasts.created'))
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      onClose()
    },
    onError: (error, data) => {
      idempotency.settle(data, error)
      const parsed = parseApiError(error)
      if (parsed.fieldErrors) {
        Object.entries(parsed.fieldErrors).forEach(([field, message]) => {
          setError(field as keyof CreateUserDto, { message })
        })
      } else {
        toast.error(parsed.message)
      }
    },
  })

  const onSubmit = handleSubmit((data) => {
    createMutation.mutate(data)
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('quickAdd.title')}
      description={t('quickAdd.description')}
      size="md"
    >
      <FormProvider {...methods}>
        <form onSubmit={onSubmit} className="space-y-3.5">
          {/* AVATAR PREVIEW STRIP */}
          <div className="flex items-center gap-2.5 bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary))] rounded-lg p-3">
            <div
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold"
              // allow-presentation-style: dynamic avatar gradient
              style={{
                background: `linear-gradient(135deg, ${avatarColors[0]}, ${avatarColors[1]})`,
                color: 'white',
              }}
            >
              {firstName?.[0]?.toUpperCase() || '?'}
            </div>
            <span className="text-xs text-[rgb(var(--text-tertiary))] leading-normal">
              {t('quickAdd.avatarHint')}
            </span>
          </div>

          {/* GROUP 1: Identity */}
          <div className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
            {t('quickAdd.sections.identity')}
          </div>

          {/* Email */}
          <TextField
            name="email"
            label={t('fields.emailAddress')}
            type="email"
            placeholder="user@example.com"
            required
            autoFocus
            disabled={isSubmitting}
          />

          {/* Name row */}
          <div className="grid grid-cols-2 gap-2.5">
            <TextField
              name="firstName"
              label={t('fields.firstName')}
              type="text"
              placeholder="John"
              required
              disabled={isSubmitting}
            />
            <TextField
              name="lastName"
              label={t('fields.lastName')}
              type="text"
              placeholder="Doe"
              required
              disabled={isSubmitting}
            />
          </div>

          {/* Phone */}
          <TextField
            name="phone"
            label={t('fields.phoneNumber')}
            type="tel"
            placeholder="+1 (555) 123-4567"
            disabled={isSubmitting}
          />

          {/* GROUP 2: Access & Role */}
          <div className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))] mt-1">
            {t('quickAdd.sections.accessRole')}
          </div>

          {/* Role */}
          <SelectField
            name="globalRole"
            label={t('quickAdd.systemRole')}
            options={[
              { value: 'TenantUser', label: t('quickAdd.roles.tenantUser') },
              { value: 'TenantAdmin', label: t('quickAdd.roles.tenantAdmin') },
            ]}
            disabled={isSubmitting}
          />

          {/* Role helper */}
          <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary))] rounded-lg p-3 text-xs text-[rgb(var(--text-tertiary))] leading-normal">
            <span className="text-[rgb(var(--text-secondary))]">{t('quickAdd.roles.tenantAdmin')}</span> {t('quickAdd.roleHelp.admin')}{' '}
            <span className="text-[rgb(var(--text-secondary))]">{t('quickAdd.roles.tenantUser')}</span> {t('quickAdd.roleHelp.user')}
          </div>

          {/* FOOTER */}
          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              {t('actions.cancel')}
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              <UserPlus className="w-4 h-4 mr-2" />
              {t('quickAdd.createUser')}
            </Button>
          </ModalFooter>
        </form>
      </FormProvider>
    </Modal>
  )
}
