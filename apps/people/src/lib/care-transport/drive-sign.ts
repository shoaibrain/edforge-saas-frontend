import type { InstitutionTelephone } from '@aibrains/shared-types'

/** What Help needs from GET /schools/:id. `transportPhone` is the number #2435 adds; until then it is absent. */
export interface SchoolPhones {
  transportPhone?: string
  institutionTelephones?: InstitutionTelephone[]
  phone?: string
}

/** The number Help calls: the school's transport line, else its main number (coordinator ruling 23 Dec). */
export function schoolPhone(school: SchoolPhones | undefined): string | undefined {
  if (!school) return undefined
  const main = school.institutionTelephones?.find((t) => t.institutionTelephoneNumberTypeDescriptor === 'Main')?.telephoneNumber
  const raw = school.transportPhone || main || school.phone
  return raw ? raw.replace(/[^\d+]/g, '') || undefined : undefined
}
