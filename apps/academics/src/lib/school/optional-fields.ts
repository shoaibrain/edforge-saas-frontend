/** Some fields are listed under one name for the whole set. */
const LISTED_AS: Record<string, string> = {
  ethnicity: 'demographics',
  ethnicityDescriptor: 'demographics',
  primaryLanguage: 'demographics',
  homeLanguage: 'demographics',
  languageDescriptor: 'demographics',
  motherTongueDescriptor: 'demographics',
  countryOfBirth: 'demographics',
  scholarshipCategory: 'scholarship',
  belowPovertyLine: 'povertyStatus',
}

/** A field the response lists as left out is unknown to the page: never shown as empty, never saved back. */
export function isOmitted(record: object, field: string): boolean {
  const listed = (record as { withheldFields?: string[] }).withheldFields
  return listed?.includes(LISTED_AS[field] ?? field) ?? false
}
