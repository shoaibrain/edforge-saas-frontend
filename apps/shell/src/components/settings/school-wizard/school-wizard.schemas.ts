/**
 * Per-step Zod schemas for the school wizard. Each step validates only its own
 * fields on "Continue". Built as factories so every message is translated.
 */

import { z } from 'zod'
import { NEPAL_PROVINCE_DISTRICTS, validatePhoneForCountry } from '@aibrains/shared-types'
import { fieldRequirement } from '@edforge/archetype'
import { ORDERED_GRADES, SCHOOL_CODE_PATTERN, validateSchoolTypeGradeRange, getCountryConfig } from './school-wizard.utils'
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
export function makeBasicInfoSchema(archetype: string | null, t: Translate, takenCodes: readonly string[] = []) {
  const governmentIdRequired = fieldRequirement('emisSchoolCode', archetype) === 'required'
  const isPabson = archetype === 'PABSON'
  const taken = new Set(takenCodes.map((code) => code.toUpperCase()))

  return z
    .object({
      name: z
        .string({ required_error: t('wizard.validation.nameLength') })
        .min(2, t('wizard.validation.nameLength'))
        .max(100, t('wizard.validation.nameLength')),
      schoolCode: z
        .string({ required_error: t('wizard.validation.schoolCodeLength') })
        .min(2, t('wizard.validation.schoolCodeLength'))
        .max(10, t('wizard.validation.schoolCodeLength'))
        .regex(SCHOOL_CODE_PATTERN, t('wizard.validation.schoolCodeChars'))
        .refine((code) => !taken.has(code.toUpperCase()), t('wizard.validation.schoolCodeTaken')),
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
    .superRefine((data, ctx) => {
      const value = (key: string) => String((data as Record<string, unknown>)[key] ?? '').trim()
      const country = value('address.country') || 'USA'
      const phone = value('phone').replace(/[\s-]/g, '')
      if (phone && !validatePhoneForCountry(phone, country)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('wizard.validation.phone'), path: ['phone'] })
      }
      if (country !== 'NPL') return
      const ward = value('address.wardNumber')
      if (ward && !(/^\d{1,2}$/.test(ward) && Number(ward) >= 1 && Number(ward) <= NEPAL_MAX_WARD)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('wizard.validation.ward', { max: NEPAL_MAX_WARD }), path: ['address.wardNumber'] })
      }
      const district = value('address.district')
      const province = value('address.province')
      if (district && province && !NEPAL_PROVINCE_DISTRICTS[province]?.includes(district)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('wizard.validation.provinceMismatch', { district }), path: ['address.province'] })
      }
    })
}

/** The most wards any Nepal municipality has (Pokhara Metropolitan City). */
const NEPAL_MAX_WARD = 33

/** The province a Nepal district is in. */
export function provinceOfDistrict(district: string): string | undefined {
  return Object.entries(NEPAL_PROVINCE_DISTRICTS).find(([, districts]) => districts.includes(district))?.[0]
}

function requiredAddressFields(data: Record<string, unknown>) {
  const country = (data['address.country'] as string) || 'USA'
  return getCountryConfig(country).addressFields.filter((f) => f.required && f.key !== 'country')
}
