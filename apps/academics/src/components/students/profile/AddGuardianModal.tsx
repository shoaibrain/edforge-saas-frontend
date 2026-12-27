/**
 * AddGuardianModal Component
 *
 * Modal for adding a guardian/parent contact to a student's profile.
 * Uses react-hook-form + zodResolver,
 * @edforge/ui Modal, dirty form guard.
 *
 * Sprint 8 - FAM-01
 */

import { useEffect, useRef } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Users } from 'lucide-react'
import { Modal, ModalFooter, Button, Field, Input, NativeSelect, Checkbox, isVersionConflict } from '@edforge/ui'
import { useDiscardConfirm } from '../../common/useDiscardConfirm'
import { useTenantContext } from '@edforge/forms'
import { phoneFormatForArchetype } from '@aibrains/shared-types'
import { useUpdateStudent } from '../../../hooks'
import { useActiveSchoolId } from '../../../stores/app.store'
import { guardiansNow } from '../../../lib/school/guardians-now'
import { leftOutOf } from '../../../lib/school/not-saved'
import { parseApiError } from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { isOmitted } from '../../../lib/school/optional-fields'

// ============================================================================
// TYPES
// ============================================================================

export interface AddGuardianModalProps {
  open: boolean
  onClose: () => void
  student: StudentProfileResponseDto
}

// ============================================================================
// FORM SCHEMA
// ============================================================================

const guardianFormSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  relationship: z.enum(['mother', 'father', 'guardian', 'grandparent', 'other']),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().min(1, 'Phone is required').max(20),
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
})

type GuardianFormData = z.infer<typeof guardianFormSchema>

// ============================================================================
// OPTIONS
// ============================================================================

const RELATIONSHIP_VALUES = [
  'mother',
  'father',
  'guardian',
  'grandparent',
  'other',
] as const

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function AddGuardianModal({
  open,
  onClose,
  student,
}: AddGuardianModalProps) {
  const { t } = useAcademicsI18n()
  const firstInputRef = useRef<HTMLInputElement>(null)
  const updateMutation = useUpdateStudent()
  const schoolId = useActiveSchoolId()

  // Sprint A.15 — archetype-aware phone format hint (e.g., +977 for PABSON).
  const { archetype, country } = useTenantContext()
  const phoneFmt = phoneFormatForArchetype(archetype, country)

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<GuardianFormData>({
    resolver: zodResolver(guardianFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      relationship: 'guardian',
      email: '',
      phone: '',
      isPrimary: false,
      canPickup: true,
    },
  })

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      reset({
        firstName: '',
        lastName: '',
        relationship: 'guardian',
        email: '',
        phone: '',
        isPrimary: false,
        canPickup: true,
      })
    }
  }, [open, reset])

  // Auto-focus first input
  useEffect(() => {
    if (open) {
      setTimeout(() => firstInputRef.current?.focus(), 100)
    }
  }, [open])

  const { requestClose: handleClose, sheet: discardSheet } = useDiscardConfirm(isDirty, onClose)

  const onSubmit = handleSubmit(async (data) => {
    const newGuardian = {
      firstName: data.firstName,
      lastName: data.lastName,
      relationship: data.relationship,
      email: data.email || undefined,
      phone: data.phone,
      isPrimary: data.isPrimary,
      canPickup: data.canPickup,
      hasPortalAccess: false,
    }

    try {
      const { guardians: existingGuardians, version } = await guardiansNow(student.studentId, schoolId)
      const reply = await updateMutation.mutateAsync({
        studentId: student.studentId,
        data: {
          guardians: [...existingGuardians, newGuardian],
          expectedVersion: version,
        },
        silent: true,
      })
      // The hook has already said what was left out.
      if (leftOutOf(reply).length === 0) toast.success(t('studentProfile.guardian.added'))
      onClose()
    } catch (error) {
      // The hook has already said that the record changed; saving again reads it afresh.
      if (isVersionConflict(error)) return
      const parsed = parseApiError(error as Error)
      if (!parsed.fieldErrors) toast.error(t('studentProfile.guardian.notSaved'))
      if (parsed.fieldErrors) {
        Object.entries(parsed.fieldErrors).forEach(([field, message]) => {
          setError(field as keyof GuardianFormData, { message })
        })
      }
    }
  })

  // Saving sends the whole list, so never save one the page did not receive.
  if (isOmitted(student, 'guardians')) return null

  return (
    <Modal presentation="panel"
      open={open}
      onClose={handleClose}
      title={t('studentProfile.guardian.addTitle')}
      description={t('studentProfile.guardian.addDescription', { student: student.fullName })}
      size="md"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {/* Name Row */}
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('studentProfile.guardian.firstName')} required error={errors.firstName?.message}>
            <Input
              {...register('firstName')}
              ref={(e) => {
                register('firstName').ref(e)
                if (e) firstInputRef.current = e
              }}
              placeholder={t('studentProfile.guardian.firstNamePlaceholder')}
              disabled={isSubmitting}
            />
          </Field>
          <Field label={t('studentProfile.guardian.lastName')} required error={errors.lastName?.message}>
            <Input
              {...register('lastName')}
              placeholder={t('studentProfile.guardian.lastNamePlaceholder')}
              disabled={isSubmitting}
            />
          </Field>
        </div>

        {/* Relationship */}
        <Controller
          name="relationship"
          control={control}
          render={({ field, fieldState }) => (
            <NativeSelect
              label={t('studentProfile.guardian.relationship')}
              required
              value={field.value}
              onChange={(v) => field.onChange(v ?? '')}
              disabled={isSubmitting}
              error={fieldState.error?.message}
              options={RELATIONSHIP_VALUES.map((value) => ({
                value,
                label: t(`studentProfile.guardian.relationships.${value}`),
              }))}
            />
          )}
        />

        {/* Contact Info */}
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('studentProfile.guardian.phone')} required error={errors.phone?.message}>
            <Input
              type="tel"
              {...register('phone')}
              prefix={
                <span className="border-r border-[rgb(var(--border-primary))] pr-2 text-[rgb(var(--text-secondary))]">
                  {phoneFmt.dialCode}
                </span>
              }
              placeholder={phoneFmt.placeholder}
              disabled={isSubmitting}
            />
          </Field>
          <Field label={t('studentProfile.guardian.email')} optionalText={null} error={errors.email?.message}>
            <Input
              type="email"
              {...register('email')}
              placeholder="guardian@example.com"
              disabled={isSubmitting}
            />
          </Field>
        </div>

        {/* Checkboxes */}
        <div className="flex items-center gap-6">
          <Controller
            name="isPrimary"
            control={control}
            render={({ field }) => (
              <Checkbox
                label={t('studentProfile.guardian.primaryContact')}
                checked={!!field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isSubmitting}
              />
            )}
          />
          <Controller
            name="canPickup"
            control={control}
            render={({ field }) => (
              <Checkbox
                label={t('studentProfile.guardian.pickupAuthorized')}
                checked={!!field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                disabled={isSubmitting}
              />
            )}
          />
        </div>

        {isDirty && (
          <p className="text-sm text-[rgb(var(--state-warning-fg))]">
            {t('studentProfile.guardian.unsavedChanges')}
          </p>
        )}

        <ModalFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || !isDirty}
            className="min-w-32"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('actions.adding')}
              </>
            ) : (
              <>
                <Users className="w-4 h-4 mr-2" />
                {t('actions.addGuardian')}
              </>
            )}
          </Button>
        </ModalFooter>
      </form>
      {discardSheet}
    </Modal>
  )
}
