/**
 * AssignToSchoolModal Component
 *
 * Modal for assigning a staff member to a school (Ed-Fi
 * StaffEducationOrganizationAssignmentAssociation).
 *
 * Features:
 * - react-hook-form with zod validation (assignStaffToSchoolSchema)
 * - School dropdown populated from /schools API
 * - FTE slider (0.00 – 1.00)
 * - Dirty-form warning on close
 */

import { useEffect, useRef } from 'react'
import { useForm, FormProvider } from 'react-hook-form'
import { friendlyZodResolver } from '../../lib/form-validation'
import { toast } from 'sonner'
import { showErrorToast } from '../../lib/requestIdToast'
import { assignStaffToSchoolSchema, type AssignStaffToSchoolDto } from '@aibrains/shared-types'
import { TextField, SelectField, DateField, CheckboxField } from '@edforge/forms'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter } from '@edforge/ui'
import { useDiscardConfirm } from '../people-ui/confirm'
import { useCreateAssignment } from '../../hooks'
import { useSchools } from '../../hooks/useSchools'
import { STAFF_ROLE_OPTIONS, jobKey } from '../../lib/people'
import { useDepartments } from '../../hooks/useDepartments'
import { parseApiError } from '../../services/people.service'
import { schoolToday } from '@edforge/date-utils'

// ============================================================================
// TYPES
// ============================================================================

export interface AssignToSchoolModalProps {
  open: boolean
  onClose: () => void
  staffId: string
  staffName: string
}

// ============================================================================
// COMPONENT
// ============================================================================

export function AssignToSchoolModal({
  open,
  onClose,
  staffId,
  staffName,
}: AssignToSchoolModalProps) {
  const { t } = useTranslation('people')
  const firstInputRef = useRef<HTMLSelectElement>(null)
  const { schools, isLoading: loadingSchools } = useSchools()
  const createAssignment = useCreateAssignment()

  const methods = useForm<AssignStaffToSchoolDto>({
    // Blank optionals (department, end date, position title) are dropped
    // before validation and left out of the body; errors read as plain copy.
    resolver: friendlyZodResolver<AssignStaffToSchoolDto>(assignStaffToSchoolSchema, {
      t,
      pick: { schoolId: t('formErrors.pickSchool'), role: t('formErrors.pickRole'), departmentId: t('formErrors.pickOne') },
      dateOrder: [['beginDate', 'endDate']],
    }),
    defaultValues: {
      schoolId: '',
      role: '' as AssignStaffToSchoolDto['role'],
      departmentId: '',
      isPrimary: false,
      beginDate: schoolToday(),
      positionTitle: '',
      fullTimeEquivalency: 1.0,
    },
  })

  const {
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting, isDirty },
  } = methods

  const fteValue = watch('fullTimeEquivalency')
  const selectedSchoolId = watch('schoolId')
  const { data: departments = [], isLoading: loadingDepts } = useDepartments(selectedSchoolId || undefined)

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      reset({
        schoolId: '',
        role: '' as AssignStaffToSchoolDto['role'],
        departmentId: '',
        isPrimary: false,
        beginDate: schoolToday(),
        positionTitle: '',
        fullTimeEquivalency: 1.0,
      })
    }
  }, [open, reset])

  // Auto-focus school dropdown
  useEffect(() => {
    if (open && !loadingSchools) {
      setTimeout(() => firstInputRef.current?.focus(), 100)
    }
  }, [open, loadingSchools])

  const { requestClose: handleClose, sheet: discardSheet } = useDiscardConfirm(isDirty, onClose)

  const onSubmit = handleSubmit(async (data) => {
    try {
      await createAssignment.mutateAsync({ staffId, data })
      toast.success(t('assignments.toasts.created'))
      onClose()
    } catch (error) {
      const parsed = parseApiError(error)
      showErrorToast(parsed.message, error)
    }
  })

  const schoolOptions = schools.map((school) => ({
    value: school.schoolId,
    label: school.localEducationAgencyName
      ? `${school.name} (${school.localEducationAgencyName})`
      : school.name,
  }))

  const departmentOptions = departments.map((d) => ({
    value: d.id,
    label: `${d.name} (${d.code})`,
  }))
  const roleOptions = STAFF_ROLE_OPTIONS.map((option) => ({
    value: option.value,
    label: t(jobKey(option.value), { defaultValue: option.label }),
  }))

  return (
    <Modal
      open={open}
      onClose={() => void handleClose()}
      presentation="panel"
      title={t('assignments.assignTitle')}
      description={t('assignments.assignDescription', { name: staffName })}
      size="lg"
    >
      <FormProvider {...methods}>
        <form onSubmit={onSubmit} className="space-y-4">
          {/* School */}
          <SelectField
            ref={firstInputRef}
            name="schoolId"
            label={t('wizard.assignment.school')}
            required
            options={schoolOptions}
            placeholder={loadingSchools ? t('wizard.assignment.loadingSchools') : t('wizard.assignment.selectSchool')}
            disabled={isSubmitting || loadingSchools}
          />

          {/* Role & Department */}
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              name="role"
              label={t('fields.role')}
              required
              options={roleOptions}
              placeholder={t('wizard.placeholders.selectRole')}
              disabled={isSubmitting}
            />
            <SelectField
              name="departmentId"
              label={t('fields.department')}
              options={departmentOptions}
              placeholder={!selectedSchoolId ? t('assignments.placeholders.selectSchoolFirst') : loadingDepts ? t('common.loading') : t('wizard.placeholders.selectDepartment')}
              disabled={isSubmitting || !selectedSchoolId || loadingDepts}
            />
          </div>

          {/* Position Title */}
          <TextField
            name="positionTitle"
            label={t('fields.positionTitle')}
            type="text"
            placeholder={t('assignments.placeholders.positionTitle')}
            disabled={isSubmitting}
          />

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <DateField
              name="beginDate"
              label={t('fields.beginDate')}
              required
              disabled={isSubmitting}
            />
            <DateField
              name="endDate"
              label={t('fields.endDate')}
              disabled={isSubmitting}
            />
          </div>

          {/* FTE Slider */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[rgb(var(--text-primary))]">
              {t('wizard.assignment.fte')}
            </label>
            <div className="flex items-center gap-4">
              <input
                // allow-native-form-control: range slider has no DS adapter equivalent
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={fteValue ?? 1}
                onChange={(e) => setValue('fullTimeEquivalency', parseFloat(e.target.value), { shouldDirty: true })}
                className="flex-1 h-2 rounded-full appearance-none bg-[rgb(var(--border-primary))] accent-[rgb(var(--tint))]"
                disabled={isSubmitting}
              />
              <span className="text-sm font-mono font-medium text-[rgb(var(--text-primary))] w-12 text-right">
                {(fteValue ?? 1).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Primary */}
          <CheckboxField
            name="isPrimary"
            label={t('assignments.setPrimary')}
            disabled={isSubmitting}
          />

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
              isLoading={isSubmitting}
              disabled={isSubmitting || loadingSchools}
              className="min-w-36"
            >
              {t('assignments.createAssignment')}
            </Button>
          </ModalFooter>
        </form>
      </FormProvider>
      {discardSheet}
    </Modal>
  )
}
