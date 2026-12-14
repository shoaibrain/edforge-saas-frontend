/**
 * School Creation/Edit Wizard
 *
 * Steps: Details → Address → District (the tenant's word) → Review.
 * Supports both create and edit modes via the `school` prop.
 */

import { useMemo } from 'react'
import { ArrowLeft, Building2, MapPin, Users, CheckCircle2, AlertTriangle } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useTranslation } from '@edforge/i18n'
import { WizardContainer } from '@edforge/wizard'
import type { WizardStep, WizardSubmitResult } from '@edforge/wizard'
import type { SchoolResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { useAuthStore } from '@/stores/auth.store'
import { useShell, useTenant } from '@/lib/shell-context'
import { tenantService } from '@/services/tenant.service'
import { edOrgKeys } from '@/hooks/useEducationOrgs'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { PABSON_NEW_SCHOOL, gradesInRange } from '@/lib/settings/archetype-options'
import {
  conflictField,
  transformWizardDataToDto,
  getDefaultGradeRange,
  getDefaultSchoolDays,
  STEP_INDEX_BASIC,
  fieldPathToStepIndex,
  flattenZodPath,
} from './school-wizard.utils'
import { makeBasicInfoSchema, makeLocationContactSchema } from './school-wizard.schemas'
import type { Translate } from './school-wizard.labels'
import { BasicInfoStep } from './steps/BasicInfoStep'
import { LocationContactStep } from './steps/LocationContactStep'
import { OrganizationStep } from './steps/OrganizationStep'
import { ReviewStep } from './steps/ReviewStep'

/** Memoize on archetype, `t` and the codes in use: Zod schemas are rebuilt only when one changes. */
function buildSchoolWizardSteps(archetype: string | null, t: Translate, takenCodes: readonly string[]): WizardStep[] {
  const labels = orgLabelKeys(archetype === 'PABSON')
  return [
    {
      id: 'basic',
      title: t('wizard.steps.basic.title'),
      description: t('wizard.steps.basic.description'),
      icon: Building2,
      schema: makeBasicInfoSchema(archetype, t, takenCodes),
      component: BasicInfoStep,
    },
    {
      id: 'location-contact',
      title: t('wizard.steps.location.title'),
      description: t('wizard.steps.location.description'),
      icon: MapPin,
      isOptional: true,
      schema: makeLocationContactSchema(t),
      component: LocationContactStep,
    },
    {
      id: 'organization',
      title: t(labels.local),
      description: t('wizard.steps.organization.description'),
      icon: Users,
      isOptional: true,
      component: OrganizationStep,
    },
    {
      id: 'review',
      title: t('wizard.steps.review.title'),
      description: t('wizard.steps.review.description'),
      icon: CheckCircle2,
      component: ReviewStep,
    },
  ]
}

function SchoolWizardHeader({ onCancel, isEditMode }: { onCancel: () => void; isEditMode: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <header className="sticky top-0 z-20 bg-[rgb(var(--background-primary))] border-b border-[rgb(var(--border-primary))]">
      <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onCancel}
            aria-label={t('wizard.header.back')}
            className="p-2 rounded-xl text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-[rgb(var(--text-primary))]">
              {t(isEditMode ? 'wizard.header.editTitle' : 'wizard.header.createTitle')}
            </h1>
            <p className="text-sm text-[rgb(var(--text-tertiary))]">
              {t(isEditMode ? 'wizard.header.editLead' : 'wizard.header.createLead')}
            </p>
          </div>
        </div>
      </div>
    </header>
  )
}

/** Flatten a SchoolResponseDto into flat wizard data keys */
function schoolToWizardData(school: SchoolResponseDto): Record<string, unknown> {
  return {
    name: school.name || '',
    shortName: school.shortName || '',
    schoolCode: school.schoolCode || '',
    emisSchoolCode: school.emisSchoolCode || '',
    schoolType: school.schoolType || 'high',
    'gradeRange.start': school.gradeRange?.start || '9',
    'gradeRange.end': school.gradeRange?.end || '12',
    'address.street1': school.address?.street1 || '',
    'address.street2': school.address?.street2 || '',
    'address.city': school.address?.city || '',
    'address.state': school.address?.state || '',
    'address.zipCode': school.address?.zipCode || '',
    'address.country': school.address?.country || 'USA',
    'address.wardNumber': school.address?.wardNumber || '',
    'address.municipality': school.address?.municipality || '',
    'address.district': school.address?.district || '',
    'address.province': school.address?.province || '',
    'address.region': school.address?.region || '',
    phone: school.phone || '',
    email: school.email || '',
    website: school.website || '',
    academicCalendarType: school.academicCalendarType || 'semester',
    localEducationAgencyId: school.localEducationAgencyId || '',
  }
}

const CONFLICT_MESSAGE = {
  schoolCode: 'wizard.validation.schoolCodeTaken',
  shortName: 'wizard.errors.shortNameTaken',
  emisSchoolCode: 'wizard.errors.governmentIdTaken',
} as const

interface SchoolWizardProps {
  onCancel: () => void
  onSuccess: () => void
  initialLeaId?: string
  /** If provided, the wizard runs in edit mode */
  school?: SchoolResponseDto
}

export function SchoolWizard({ onCancel, onSuccess, initialLeaId, school }: SchoolWizardProps) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const { resolvedSettings, workspaceConfirmedAt, availableSchools } = useShell()
  const { archetype } = useTenant()
  const queryClient = useQueryClient()
  const isEditMode = !!school

  const takenCodes = useMemo(
    () => (availableSchools ?? []).filter((s) => s.id !== school?.schoolId && s.code).map((s) => s.code),
    [availableSchools, school?.schoolId],
  )
  const steps = useMemo(() => buildSchoolWizardSteps(archetype, t, takenCodes), [archetype, t, takenCodes])

  const initialData = useMemo(
    () => {
      if (school) {
        return schoolToWizardData(school)
      }
      const isPabson = archetype === 'PABSON'
      const defaultRange = isPabson ? { start: PABSON_NEW_SCHOOL.gradeStart, end: PABSON_NEW_SCHOOL.gradeEnd } : getDefaultGradeRange('high')
      // PABSON schools are in Nepal, so the address form opens in Nepal's shape.
      const defaultCountry = isPabson ? 'NPL' : 'USA'
      return {
        schoolType: isPabson ? PABSON_NEW_SCHOOL.schoolType : 'high',
        'gradeRange.start': defaultRange.start,
        'gradeRange.end': defaultRange.end,
        'address.country': defaultCountry,
        calendarSystem: resolvedSettings.calendarSystem,
        academicCalendarType: resolvedSettings.calendarSystem === 'bikram_sambat' ? 'annual' : 'semester',
        schoolDays: getDefaultSchoolDays(resolvedSettings.calendarSystem),
        ...(initialLeaId ? { localEducationAgencyId: initialLeaId } : {}),
      }
    },
    [initialLeaId, school, archetype, resolvedSettings.calendarSystem],
  )

  // The server enables every catalog grade between the first and last, Pre-K and Kindergarten included; a PABSON school keeps only its own.
  const keepArchetypeGrades = async (created: unknown, range: { start: string; end: string } | undefined) => {
    const schoolId = (created as { schoolId?: string; id?: string } | undefined)?.schoolId ?? (created as { id?: string } | undefined)?.id
    if (archetype !== 'PABSON' || !schoolId || !range) return
    const grades = gradesInRange(archetype, range.start, range.end)
    if (grades.length === 0) return
    try {
      await tenantService.patchSchoolGradeLevels(schoolId, { enabledGradeLevels: grades })
    } catch {
      toast.warning(t('wizard.toasts.gradesNotTrimmed'))
    }
  }

  const handleSubmit = async (data: Record<string, unknown>): Promise<void | WizardSubmitResult> => {
    try {
      const dto = transformWizardDataToDto(data)
      if (isEditMode && school) {
        await tenantService.updateSchool(school.schoolId, dto)
      } else {
        const created = await tenantService.createSchool(dto)
        await keepArchetypeGrades(created, dto.gradeRange)
      }
      // The school switcher reads ['schools', tenantId]; the Organization page reads the hierarchy.
      queryClient.invalidateQueries({ queryKey: ['schools', user?.tenantId] })
      queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      toast.success(t(isEditMode ? 'wizard.toasts.updated' : 'wizard.toasts.created'))
      onSuccess()
    } catch (error: unknown) {
      const errorData = (error as { response?: { data?: Record<string, unknown> } })?.response?.data
      // The identity service sends this code as `errorCode`, not `code`.
      const errorCode = readApiError(error).code ?? errorData?.errorCode

      const conflict = conflictField((error as { response?: { status?: number } })?.response?.status, errorCode)
      if (conflict) {
        const msg = t(CONFLICT_MESSAGE[conflict])
        toast.error(msg)
        return { serverErrors: { [conflict]: msg }, targetStepIndex: STEP_INDEX_BASIC }
      }

      if (errorCode === 'EMIS_CODE_REQUIRED') {
        const msg = t('wizard.validation.governmentIdRequired')
        toast.error(msg)
        return { serverErrors: { emisSchoolCode: msg }, targetStepIndex: STEP_INDEX_BASIC }
      }

      // Server text is never shown: each rejected field gets the same translated line.
      const fieldErrors = Array.isArray(errorData?.errors) ? (errorData.errors as Array<{ path?: unknown }>) : []
      const serverErrors: Record<string, string> = {}
      for (const e of fieldErrors) {
        const path = flattenZodPath(e.path)
        if (path) serverErrors[path] = t('wizard.errors.fieldRejected')
      }
      const paths = Object.keys(serverErrors)
      if (paths.length > 0) {
        toast.error(t('wizard.toasts.fixFields', { count: paths.length }))
        return { serverErrors, targetStepIndex: fieldPathToStepIndex(paths[0]) }
      }

      showErrorToast(serverErrorMessage(error, t), error)
      throw error
    }
  }

  return (
    <>
      {!workspaceConfirmedAt && !isEditMode && (
        <div className="max-w-4xl mx-auto px-6 pt-4">
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border)/0.35)]">
            <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-warning-fg))] flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[rgb(var(--state-warning-fg))]">
              {t('wizard.workspaceBanner.text')}{' '}
              <a href="/settings/workspace" className="font-medium underline hover:no-underline">
                {t('wizard.workspaceBanner.link')}
              </a>
            </div>
          </div>
        </div>
      )}
      <WizardContainer
        steps={steps}
        initialData={initialData}
        onSubmit={handleSubmit}
        onCancel={onCancel}
        header={<SchoolWizardHeader onCancel={onCancel} isEditMode={isEditMode} />}
        footerVariant="inline"
        submitText={t(isEditMode ? 'wizard.actions.save' : 'wizard.actions.create')}
      />
    </>
  )
}
