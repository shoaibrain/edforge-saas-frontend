/**
 * Per-step Zod schemas for the school wizard. Each step validates only its own
 * fields on "Continue". Built as factories so every message is translated.
 */

import { z } from 'zod'
import { fieldRequirement } from '@edforge/archetype'
import { ORDERED_GRADES, validateSchoolTypeGradeRange, getCountryConfig } from './school-wizard.utils'
import { addressFieldLabel, schoolTypeLabel, type Translate } from './school-wizard.labels'

/**
 * The server takes 8 to 10 digits for every organization, and exactly 9 for
 * PABSON (shared-types `iemisSchoolCodeSchema`; the 9-digit width is checked
 * in the school service, so other archetypes don't inherit it). The code
 * can't be corrected once the school exists.
 */
export const GOVERNMENT_SCHOOL_ID_PATTERN = /^\d{9}$/
export const GOVERNMENT_SCHOOL_ID_RANGE_PATTERN = /^\d{8,10}$/

const SCHOOL_TYPES = ['elementary', 'middle', 'high', 'k12', 'charter', 'private', 'vocational', 'special_education'] as const

/**
 * Required-ness comes from the archetype feature matrix, so a governance body
 * that needs the Government school ID is a data change, not a code change.
 */
export function makeBasicInfoSchema(archetype: string | null, t: Translate) {
  const governmentIdRequired = fieldRequirement('emisSchoolCode', archetype) === 'required'
  const isPabson = archetype === 'PABSON'

  return z
    .object({
      name: z
        .string({ required_error: t('wizard.validation.nameLength') })
        .min(2, t('wizard.validation.nameLength'))
        .max(100, t('wizard.validation.nameLength')),
      schoolCode: z
        .string({ required_error: t('wizard.validation.schoolCodeLength') })
        .min(2, t('wizard.validation.schoolCodeLength'))
        .max(10, t('wizard.validation.schoolCodeLength')),
      emisSchoolCode: z
        .string()
        .optional()
        .superRefine((value, ctx) => {
          if (!value) {
            if (governmentIdRequired) {
              ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('wizard.validation.governmentIdRequired') })
            }
            return
          }
          if (isPabson ? !GOVERNMENT_SCHOOL_ID_PATTERN.test(value) : !GOVERNMENT_SCHOOL_ID_RANGE_PATTERN.test(value)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: t(isPabson ? 'wizard.validation.governmentIdFormat' : 'wizard.validation.governmentIdFormatRange'),
            })
          }
        }),
      schoolType: z.enum(SCHOOL_TYPES, { errorMap: () => ({ message: t('wizard.validation.schoolType') }) }),
      'gradeRange.start': z
        .string({ required_error: t('wizard.validation.gradeStart') })
        .min(1, t('wizard.validation.gradeStart')),
      'gradeRange.end': z
        .string({ required_error: t('wizard.validation.gradeEnd') })
        .min(1, t('wizard.validation.gradeEnd')),
    })
    .refine(
      (data) => {
        const startIdx = (ORDERED_GRADES as readonly string[]).indexOf(data['gradeRange.start'])
        const endIdx = (ORDERED_GRADES as readonly string[]).indexOf(data['gradeRange.end'])
        return startIdx <= endIdx
      },
      { message: t('wizard.validation.gradeOrder'), path: ['gradeRange.end'] },
    )
    .refine(
      (data) =>
        validateSchoolTypeGradeRange(data.schoolType, {
          start: data['gradeRange.start'],
          end: data['gradeRange.end'],
        }) === null,
      (data) => ({
        message: t('wizard.validation.gradesDontFitType', { type: schoolTypeLabel(t, data.schoolType) }),
        path: ['gradeRange.end'],
      }),
    )
}

/** Step 2: formats are checked only when filled; a started address must be complete. */
export function makeLocationContactSchema(t: Translate) {
  return z
    .object({
      email: z.union([z.string().email(t('wizard.validation.email')), z.literal('')]).optional(),
      website: z.union([z.string().url(t('wizard.validation.website')), z.literal('')]).optional(),
    })
    .passthrough()
    .refine(
      (data) => {
        const requiredKeys = requiredAddressFields(data).map((f) => f.key)
        const filled = (k: string) => !!(data as Record<string, unknown>)[`address.${k}`]
        return !requiredKeys.some(filled) || requiredKeys.every(filled)
      },
      (data) => ({
        message: t('wizard.validation.addressIncomplete', {
          fields: requiredAddressFields(data)
            .map((f) => addressFieldLabel(t, f.key, f.label))
            .join(', '),
        }),
        path: ['address.street1'],
      }),
    )
}

function requiredAddressFields(data: Record<string, unknown>) {
  const country = (data['address.country'] as string) || 'USA'
  return getCountryConfig(country).addressFields.filter((f) => f.required && f.key !== 'country')
}
