/**
 * Translated labels for the codes the school wizard shows: school types,
 * grades, countries, address fields and term structures. The codes come from
 * the shared-types registries; the words come from `settings:wizard.*`.
 */

import { COUNTRY_OPTIONS, GRADE_LEVEL_OPTIONS, SCHOOL_TYPE_OPTIONS } from './school-wizard.utils'

export type Translate = (key: string, options?: Record<string, unknown>) => string

export const ACADEMIC_CALENDAR_TYPES = ['annual', 'semester', 'trimester', 'quarter'] as const

export const ADDRESS_FIELD_KEYS = [
  'street1',
  'street2',
  'city',
  'state',
  'zipCode',
  'region',
  'wardNumber',
  'municipality',
  'district',
  'province',
  'country',
] as const

export function schoolTypeLabel(t: Translate, value: string): string {
  const fallback = SCHOOL_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? value
  return t(`wizard.schoolTypes.${value}`, { defaultValue: fallback })
}

export function schoolTypeOptions(t: Translate) {
  return SCHOOL_TYPE_OPTIONS.map((o) => ({ value: o.value, label: schoolTypeLabel(t, o.value) }))
}

export function gradeLabel(t: Translate, code: string): string {
  if (/^\d+$/.test(code)) return t('wizard.grades.numbered', { grade: code })
  const fallback = GRADE_LEVEL_OPTIONS.find((o) => o.value === code)?.label ?? code
  return t(`wizard.grades.${code}`, { defaultValue: fallback })
}

export function gradeOptions(t: Translate) {
  return GRADE_LEVEL_OPTIONS.map((o) => ({ value: o.value, label: gradeLabel(t, o.value) }))
}

export function countryLabel(t: Translate, code: string): string {
  const fallback = COUNTRY_OPTIONS.find((o) => o.value === code)?.label ?? code
  return t(`wizard.countries.${code}`, { defaultValue: fallback })
}

export function countryOptions(t: Translate) {
  return COUNTRY_OPTIONS.map((o) => ({ value: o.value, label: countryLabel(t, o.value) }))
}

export function addressFieldLabel(t: Translate, key: string, fallback?: string): string {
  return t(`wizard.location.address.${key}`, { defaultValue: fallback ?? key })
}

/** Province names are translated; district and state names stay as the registry spells them. */
export function addressOptionLabel(t: Translate, fieldKey: string, option: { value: string; label: string }): string {
  if (fieldKey !== 'province') return option.label
  return t(`wizard.location.provinces.${option.value}`, { defaultValue: option.label })
}

export function calendarTypeLabel(t: Translate, value: string): string {
  return t(`wizard.location.calendarType.options.${value}`, { defaultValue: value })
}

export function calendarTypeOptions(t: Translate) {
  return ACADEMIC_CALENDAR_TYPES.map((value) => ({ value, label: calendarTypeLabel(t, value) }))
}
