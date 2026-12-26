/**
 * EditGuardianModal Component
 *
 * Modal for correcting an existing guardian/parent contact on a student's
 * profile. Mirrors AddGuardianModal, but hydrates from the guardian matched by
 * `guardianId` and replaces that entry in place instead of appending.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Users } from 'lucide-react'
import { Modal, ModalFooter, Button, Field, Input, NativeSelect, Checkbox, SaveConflictSheet } from '@edforge/ui'
import { formatSchoolTime } from '@edforge/date-utils'
import { useDiscardConfirm } from '../../common/useDiscardConfirm'
import { useTenantContext } from '@edforge/forms'
import { guardianRelationshipSchema, phoneFormatForArchetype } from '@aibrains/shared-types'
import { useUpdateStudent } from '../../../hooks'
import { useActiveSchoolId } from '../../../stores/app.store'
import { saveGuardians } from '../../../lib/school/save-guardians'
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

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]

const formValues = (g: Guardian): GuardianFormData => ({
  firstName: g.firstName,
  lastName: g.lastName,
  relationship: g.relationship,
  email: g.email || '',
  phone: g.phone || '',
  isPrimary: !!g.isPrimary,
  canPickup: !!g.canPickup,
})

const FIELD_LABELS: Record<keyof GuardianFormData, string> = {
  firstName: 'firstName',
  lastName: 'lastName',
  relationship: 'relationship',
  email: 'email',
  phone: 'phone',
  isPrimary: 'primaryContact',
  canPickup: 'pickupAuthorized',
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
  const { t, i18n } = useAcademicsI18n()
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
    getValues,
    setError,
    formState: { errors, isSubmitting, isDirty, dirtyFields },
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

  // What the person was shown when they opened this guardian; a save is checked against it.
  const shown = useRef<{ id: string; values: GuardianFormData } | null>(null)
  const [conflict, setConflict] = useState<{ latest: GuardianFormData; keys: (keyof GuardianFormData)[]; savedAt?: string } | null>(null)

  useEffect(() => {
    if (!open) {
      shown.current = null
      setConflict(null)
      return
    }
    if (!guardian) return
    const values = formValues(guardian)
    const first = shown.current?.id !== guardian.guardianId
    if (first) shown.current = { id: guardian.guardianId ?? '', values }
    // A later read of the same guardian keeps what was typed.
    reset(values, first ? undefined : { keepDirtyValues: true })
  }, [open, guardian, reset])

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

    const before = shown.current?.values
    let found: typeof conflict = null
    let gone = false
    let reply: object | undefined
    try {
      const saved = await saveGuardians(
        student.studentId,
        schoolId,
        (latest) => {
          const theirs = latest.guardians.find((g) => g.guardianId === guardianId)
          if (!theirs) {
            gone = true
            return null
          }
          const now = formValues(theirs)
          const keys = (Object.keys(changed) as (keyof GuardianFormData)[]).filter(
            (key) => before && now[key] !== before[key] && now[key] !== (changed[key] ?? ''),
          )
          if (keys.length > 0) {
            found = { latest: now, keys, savedAt: latest.updatedAt }
            return null
          }
          // Spread the stored guardian first so guardianId, hasPortalAccess and every
          // field this form does not expose survive; the backend replaces the whole array.
          return latest.guardians.map((g) => (g.guardianId === guardianId ? { ...g, ...changed } : g))
        },
        async (body) => (reply = await updateMutation.mutateAsync({ studentId: student.studentId, data: body, silent: true })),
      )
      if (gone) {
        toast.error(t('studentProfile.guardian.gone'))
        onClose()
        return
      }
      if (!saved) {
        setConflict(found)
        return
      }
      // The hook has already said what was left out.
      if (leftOutOf(reply).length === 0) toast.success(t('studentProfile.guardian.saved'))
      onClose()
    } catch (error) {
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

  const display = (key: keyof GuardianFormData, values: Partial<GuardianFormData>) => {
    const value = values[key]
    if (typeof value === 'boolean') return t(value ? 'common:yes' : 'common:no')
    if (key === 'relationship') return t(`studentProfile.guardian.relationships.${value}`)
    return String(value ?? '')
  }
  // Both choices start again from the latest; "mine" keeps what was typed on top of it.
  const rebase = (keepMine: boolean) => {
    if (!conflict || !shown.current) return
    shown.current = { ...shown.current, values: conflict.latest }
    reset(conflict.latest, keepMine ? { keepDirtyValues: true } : undefined)
    setConflict(null)
  }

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
      {conflict && (
        <SaveConflictSheet
          rows={conflict.keys.map((key) => ({
            label: t(`studentProfile.guardian.${FIELD_LABELS[key]}`),
            latest: display(key, conflict.latest),
            mine: display(key, getValues()),
          }))}
          text={{
            title: t('studentProfile.guardian.changedTitle'),
            savedAt: conflict.savedAt ? t('common:saveConflict.savedAt', { time: formatSchoolTime(conflict.savedAt, { language: i18n.language }) }) : undefined,
            body: t('common:saveConflict.body'),
            latest: t('common:saveConflict.latest'),
            yours: t('common:saveConflict.yours'),
            foot: t('common:saveConflict.foot'),
            saveMine: t('common:saveConflict.saveMine'),
            useLatest: t('common:saveConflict.useLatest'),
            empty: t('common:saveConflict.empty'),
          }}
          busy={isSubmitting}
          onClose={() => setConflict(null)}
          onSaveMine={() => {
            rebase(true)
            void onSubmit()
          }}
          onUseLatest={() => rebase(false)}
        />
      )}
    </Modal>
  )
}
