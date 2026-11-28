/**
 * The school profile form (Profile tab): what changed, and whether the server
 * will take it. Rules mirror shared-types `updateSchoolSchema`:
 * - name 2 to 100 characters; email, website and phone are checked formats
 *   (phone is E.164: country code, digits only) and can't be cleared once set;
 * - the address goes whole (`schoolAddressSchema`): a street, and for
 *   country 'USA' a state and ZIP, for 'NPL' a district and province.
 *   A school with no country on record counts as 'USA' on the server, so the
 *   archetype's country is sent.
 */
import type { UpdateSchoolDto } from '@aibrains/shared-types'

export interface ProfileForm {
  name: string
  shortName: string
  schoolType: string
  website: string
  phone: string
  email: string
  street1: string
  city: string
  state: string
  zipCode: string
  wardNumber: string
  municipality: string
  district: string
  province: string
}

export interface DayForm {
  schoolDays: number[]
  startTime: string
  endTime: string
  periodDuration: number
}

export const ADDRESS_KEYS = ['street1', 'city', 'state', 'zipCode', 'wardNumber', 'municipality', 'district', 'province'] as const
const CONTACT_KEYS = ['name', 'shortName', 'schoolType', 'website', 'phone', 'email'] as const

export const PERIOD_MIN = 15
export const PERIOD_MAX = 180

/** Spaces, dashes, dots and brackets out, so "+977 1-400 0000" reads as E.164. */
export function normalizePhone(value: string): string {
  return value.replace(/[\s().-]/g, '')
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[1-9]\d{1,14}$/

function isWebAddress(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')
  } catch {
    return false
  }
}

export function addressChanged(before: ProfileForm, after: ProfileForm): boolean {
  return ADDRESS_KEYS.some((k) => after[k].trim() !== before[k].trim())
}

/**
 * Changed fields only. The address goes whole when any part of it changed,
 * built on the address the server holds (street2, region and the rest are
 * kept) with the country on record, or the archetype's when there is none.
 */
export function schoolProfilePatch(
  before: ProfileForm,
  after: ProfileForm,
  existingAddress: Record<string, unknown> | null | undefined,
  defaultCountry: 'NPL' | 'USA',
): UpdateSchoolDto {
  const patch: Record<string, unknown> = {}
  for (const key of CONTACT_KEYS) {
    const value = after[key].trim()
    if (value === before[key].trim()) continue
    patch[key] = key === 'phone' ? normalizePhone(value) : value
  }
  if (addressChanged(before, after)) {
    const { postalCode: _legacy, ...kept } = existingAddress ?? {}
    void _legacy
    patch.address = {
      ...kept,
      ...Object.fromEntries(ADDRESS_KEYS.map((k) => [k, after[k].trim() || undefined])),
      country: (typeof kept.country === 'string' && kept.country) || defaultCountry,
    }
  }
  return patch as UpdateSchoolDto
}

export function schoolDayPatch(before: DayForm, after: DayForm): Partial<DayForm> {
  const patch: Partial<DayForm> = {}
  if (after.schoolDays.join(',') !== before.schoolDays.join(',')) patch.schoolDays = after.schoolDays
  if (after.startTime !== before.startTime) patch.startTime = after.startTime
  if (after.endTime !== before.endTime) patch.endTime = after.endTime
  if (after.periodDuration !== before.periodDuration) patch.periodDuration = after.periodDuration
  return patch
}

export type ProfileErrors = Partial<Record<keyof ProfileForm, string>>
export type DayErrors = Partial<Record<'schoolDays' | 'endTime' | 'periodDuration', string>>

/** i18n keys (namespace `settings`) per field; empty when the server will take the change. */
export function validateProfile(before: ProfileForm, after: ProfileForm, country: string): ProfileErrors {
  const errors: ProfileErrors = {}
  const value = (k: keyof ProfileForm) => after[k].trim()
  const name = value('name')
  if (name.length < 2 || name.length > 100) errors.name = 'schoolProfile.validation.name'
  for (const key of ['email', 'website', 'phone'] as const) {
    const now = value(key)
    if (!now) {
      if (before[key].trim()) errors[key] = 'schoolProfile.validation.cantClear'
      continue
    }
    if (now === before[key].trim()) continue
    if (key === 'email' && !EMAIL.test(now)) errors.email = 'schoolProfile.validation.email'
    if (key === 'website' && !isWebAddress(now)) errors.website = 'schoolProfile.validation.website'
    if (key === 'phone' && !PHONE.test(normalizePhone(now))) errors.phone = 'schoolProfile.validation.phone'
  }
  if (addressChanged(before, after)) {
    if (!value('street1')) errors.street1 = 'schoolProfile.validation.required'
    if (country === 'USA') {
      if (!value('state')) errors.state = 'schoolProfile.validation.required'
      if (!value('zipCode')) errors.zipCode = 'schoolProfile.validation.required'
    }
    if (country === 'NPL') {
      if (!value('district')) errors.district = 'schoolProfile.validation.required'
      if (!value('province')) errors.province = 'schoolProfile.validation.required'
    }
  }
  return errors
}

export function validateDay(day: DayForm): DayErrors {
  const errors: DayErrors = {}
  if (day.schoolDays.length === 0) errors.schoolDays = 'schoolProfile.validation.days'
  if (day.startTime && day.endTime && day.endTime <= day.startTime) errors.endTime = 'schoolProfile.validation.times'
  if (!Number.isInteger(day.periodDuration) || day.periodDuration < PERIOD_MIN || day.periodDuration > PERIOD_MAX) {
    errors.periodDuration = 'schoolProfile.validation.period'
  }
  return errors
}
