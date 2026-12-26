import type { InstitutionTelephone } from '@aibrains/shared-types'

export interface SchoolPhones {
  transportPhone?: string
  institutionTelephones?: InstitutionTelephone[]
  phone?: string
}

/** The office number a family calls about the bus: the transport line once #2435 adds it, else the main number. */
export function schoolPhone(school: SchoolPhones | undefined): string | undefined {
  if (!school) return undefined
  const main = school.institutionTelephones?.find((t) => t.institutionTelephoneNumberTypeDescriptor === 'Main')?.telephoneNumber
  const raw = school.transportPhone || main || school.phone
  return raw ? raw.replace(/[^\d+]/g, '') || undefined : undefined
}
