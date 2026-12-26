import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'

const NAMED = [
  'firstName', 'middleName', 'lastName', 'dateOfBirth', 'gender', 'sexDescriptor', 'currentGradeLevel',
  'contactInfo', 'address', 'guardians', 'emergencyContacts', 'medicalInfo', 'disabilities', 'accommodations',
  'specialPrograms', 'notes', 'demographics', 'ethnicity', 'ethnicityDescriptor', 'primaryLanguage', 'homeLanguage',
  'languageDescriptor', 'motherTongueDescriptor', 'countryOfBirth', 'isTransferred', 'belowPovertyLine',
  'povertyStatus', 'scholarship', 'scholarshipCategory',
]

export function leftOutOf(reply: object | undefined): string[] {
  return (reply as { notSavedFields?: string[] } | undefined)?.notSavedFields ?? []
}

/** A save can keep some fields and leave others out. Says which, and returns true, so the caller never adds "Saved". */
export function reportNotSaved(reply: object | undefined): boolean {
  const fields = leftOutOf(reply)
  if (!fields.length) return false
  const names = fields.map((f) =>
    i18n.t(`academics:studentsModule.notSaved.fields.${NAMED.includes(f) ? f : 'other'}`),
  )
  toast.warning(i18n.t('academics:studentsModule.notSaved.title'), {
    description: [...new Set(names)].join(', '),
    duration: 15000,
  })
  return true
}
