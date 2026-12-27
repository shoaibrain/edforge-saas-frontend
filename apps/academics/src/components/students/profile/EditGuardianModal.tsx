/**
 * EditGuardianModal Component
 *
 * Modal for correcting an existing guardian/parent contact on a student's
 * profile. Mirrors AddGuardianModal, but hydrates from the guardian matched by
 * `guardianId` and replaces that entry in place instead of appending.
 */

import { useEffect, useMemo, useRef } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Users } from 'lucide-react'
import { Modal, ModalFooter, Button, Field, Input, NativeSelect, Checkbox, isVersionConflict } from '@edforge/ui'
import { useDiscardConfirm } from '../../common/useDiscardConfirm'
import { useTenantContext } from '@edforge/forms'
import { guardianRelationshipSchema, phoneFormatForArchetype } from '@aibrains/shared-types'
import { useUpdateStudent } from '../../../hooks'
import { useActiveSchoolId } from '../../../stores/app.store'
import { guardiansNow } from '../../../lib/school/guardians-now'
import { leftOutOf } from '../../../lib/school/not-saved'
import { parseApiError } from '../../../services/academics.service'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

// ============================================================================
// TYPES
// ============================================================================

export interface EditGuardianModalProps {
  open: boolean
  onClose: () => void
  student: StudentProfileResponseDto
  guardianId: string | null
}

// ============================================================================
// FORM SCHEMA
// ============================================================================

// Every value guardianRelationshipSchema accepts, so a guardian created through
// the enrolment form can still be hydrated and saved.
const RELATIONSHIP_VALUES = guardianRelationshipSchema.options

const guardianFormSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  relationship: z.enum(RELATIONSHIP_VALUES),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().min(1, 'Phone is required').max(20),
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
})

type GuardianFormData = z.infer<typeof guardianFormSchema>

function formOf(guardian: NonNullable<StudentProfileResponseDto['guardians']>[number]): GuardianFormData {
  return {
    firstName: guardian.firstName,
    lastName: guardian.lastName,
    relationship: guardian.relationship,
    email: guardian.email || '',
    phone: guardian.phone || '',
    isPrimary: !!guardian.isPrimary,
    canPickup: !!guardian.canPickup,
  }
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function EditGuardianModal({
  open,
  onClose,
  student,
  guardianId,
}: EditGuardianModalProps) {
  const { t } = useAcademicsI18n()
  const firstInputRef = useRef<HTMLInputElement>(null)
  const updateMutation = useUpdateStudent()
  const schoolId = useActiveSchoolId()

  const { archetype, country } = useTenantContext()
  const phoneFmt = phoneFormatForArchetype(archetype, country)

  const guardian = useMemo(
    () =>
      guardianId
        ? (student.guardians || []).find((g) => g.guardianId === guardianId)
        : undefined,
    [student.guardians, guardianId],
  )

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty, dirtyFields, defaultValues },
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

  // Filled once per opening: a refetch must not wipe what was typed, or move what it was typed over.
  const openedFor = useRef<string | null>(null)
  useEffect(() => {
    const key = open && guardian ? (guardianId ?? null) : null
    if (key === openedFor.current) return
    openedFor.current = key
    if (key && guardian) reset(formOf(guardian))
  }, [open, guardian, guardianId, reset])

  // Auto-focus first input
  useEffect(() => {
    if (open) {
      setTimeout(() => firstInputRef.current?.focus(), 100)
    }
  }, [open])

  const { requestClose: handleClose, sheet: discardSheet } = useDiscardConfirm(isDirty, onClose)

  const onSubmit = handleSubmit(async (data) => {
    if (!guardianId) return
    const changed: Partial<GuardianFormData> = Object.fromEntries(
      (Object.keys(data) as (keyof GuardianFormData)[]).filter((k) => dirtyFields[k]).map((k) => [k, data[k]]),
    )
    if ('email' in changed) changed.email = data.email || undefined

    try {
      const { guardians: current, version } = await guardiansNow(student.studentId, schoolId)
      const theirs = current.find((g) => g.guardianId === guardianId)
      if (!theirs) {
        toast.error(t('studentProfile.guardian.gone'))
        onClose()
        return
      }
      const now = formOf(theirs)
      const clash = (Object.keys(changed) as (keyof GuardianFormData)[]).some(
        (k) => now[k] !== defaultValues?.[k] && now[k] !== data[k],
      )
      if (clash) {
        reset(now, { keepDirtyValues: true })
        toast.info(t('common:conflict.reloaded'))
        return
      }
      // Spread the stored guardian first so guardianId, hasPortalAccess and every
      // field this form does not expose survive; the backend replaces the whole array.
      const guardians = current.map((g) => (g.guardianId === guardianId ? { ...g, ...changed } : g))
      const reply = await updateMutation.mutateAsync({
        studentId: student.studentId,
        data: { guardians, expectedVersion: version },
        silent: true,
      })
      // The hook has already said what was left out.
      if (leftOutOf(reply).length === 0) toast.success(t('studentProfile.guardian.saved'))
      onClose()
    } catch (error) {
      // The hook has already said that the record changed; saving again reads it afresh.
      if (isVersionConflict(error)) return
      const parsed = parseApiError(error)
      if (!parsed.fieldErrors) toast.error(t('studentProfile.guardian.notSaved'))
      if (parsed.fieldErrors) {
        Object.entries(parsed.fieldErrors).forEach(([field, message]) => {
          setError(field as keyof GuardianFormData, { message })
        })
      }
    }
  })

  if (!guardian) return null

  return (
    <Modal presentation="panel"
      open={open}
      onClose={handleClose}
      title={t('studentProfile.guardian.editTitle')}
      description={t('studentProfile.guardian.editDescription', {
        guardian: `${guardian.firstName} ${guardian.lastName}`,
      })}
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
                {t('actions.saving')}
              </>
            ) : (
              <>
                <Users className="w-4 h-4 mr-2" />
                {t('actions.saveGuardian')}
              </>
            )}
          </Button>
        </ModalFooter>
      </form>
      {discardSheet}
    </Modal>
  )
}
