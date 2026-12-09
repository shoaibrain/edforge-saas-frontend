/**
 * The school's contacts (Ed-Fi Contact, #1626) as the people view reads them.
 * Pure, so the rules are unit-tested.
 */
import type { ContactResponseDto, GuardianLinkStatus } from '@aibrains/shared-types'

/** The portal link the row shows: linked when the adult has a login, else what their children's links say. */
export function contactLink(c: ContactResponseDto): GuardianLinkStatus {
  if (c.loginUserId) return 'linked'
  const all = c.studentAssociations.map((a) => a.portalAccess)
  for (const s of ['failed', 'invited', 'linked'] as const) if (all.includes(s)) return s
  return 'missing'
}

export function phoneOf(c: ContactResponseDto): string | undefined {
  return [...c.phones].sort((a, b) => a.orderOfPriority - b.orderOfPriority)[0]?.telephoneNumber
}

export function emailOf(c: ContactResponseDto): string | undefined {
  return (c.emails.find((e) => e.primaryEmailAddressIndicator) ?? c.emails[0])?.electronicMailAddress
}
