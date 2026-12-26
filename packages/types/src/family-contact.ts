/**
 * Whether a family's contact, or the payer on an agreement, may be offered a
 * call or a message, or have a number or address printed. Both are plain
 * snapshots: only the children's guardian records say who is marked
 * `contactRestricted`.
 */

export interface ContactSnapshot {
  name?: string | null
  phone?: string | null
  email?: string | null
  /** The guardian Contact the snapshot is kept from, when known. */
  contactId?: string | null
}

/** `FamilyResponse.payerContactId`: the guardian Contact `primaryContact` is kept from. */
export function familyContactId(family: object): string | undefined {
  return (family as { payerContactId?: string }).payerContactId
}

export interface GuardianReach {
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  alternatePhone?: string | null
  email?: string | null
  contactId?: string | null
  contactRestricted?: boolean
}

const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
/** One number with or without a country code or a leading zero: the last 8 digits. */
const sameNumber = (a: string, b: string) => !!a && !!b && (a.length < 8 || b.length < 8 ? a === b : a.slice(-8) === b.slice(-8))
const words = (v: string | null | undefined) => (v ?? '').toLowerCase().split(/\s+/).filter(Boolean).sort().join(' ')

function samePerson(c: ContactSnapshot, g: GuardianReach): boolean {
  if (c.contactId && g.contactId === c.contactId) return true
  if ([g.phone, g.alternatePhone].some((p) => sameNumber(digits(c.phone), digits(p)))) return true
  if (c.email && g.email && c.email.trim().toLowerCase() === g.email.trim().toLowerCase()) return true
  const name = words(c.name)
  return !!name && name === words(`${g.firstName ?? ''} ${g.lastName ?? ''}`)
}

/** Whether `contact`, who need not be a guardian at all, is someone a record marks `contactRestricted`. */
export function isRestrictedContact(contact: ContactSnapshot, guardians: readonly GuardianReach[]): boolean {
  return guardians.some((g) => g.contactRestricted && samePerson(contact, g))
}

/**
 * `guardians` are all guardian records of the children concerned, undefined
 * while any of them has not been read: then the answer is no. Where one of them
 * is restricted, the contact must be recognised as someone who is not.
 */
export function mayReachContact(contact: ContactSnapshot, guardians: readonly GuardianReach[] | undefined): boolean {
  if (!guardians) return false
  if (!guardians.some((g) => g.contactRestricted)) return true
  const same = guardians.filter((g) => samePerson(contact, g))
  return same.length > 0 && !same.some((g) => g.contactRestricted)
}

/**
 * The same mark, over lists already in hand: a guardian marked
 * `contactRestricted` on one child's record is marked on every brother's and
 * sister's in the same family. No read of its own; a reader without the
 * family list gets the records unchanged.
 */
export function withFamilyMarks<G extends GuardianReach, S extends { studentId: string; guardians?: G[] | null }>(
  students: readonly S[],
  families: readonly { memberStudentIds?: readonly string[] | null }[],
): S[] {
  const byId = new Map(students.map((s) => [s.studentId, s]))
  const marks = new Map<string, GuardianReach[]>()
  for (const family of families) {
    const ids = family.memberStudentIds ?? []
    const marked = ids.flatMap((id) => byId.get(id)?.guardians?.filter((g) => g.contactRestricted) ?? [])
    if (marked.length) for (const id of ids) marks.set(id, [...(marks.get(id) ?? []), ...marked])
  }
  if (!marks.size) return students as S[]
  return students.map((s) => {
    const marked = marks.get(s.studentId)
    if (!marked || !s.guardians?.length) return s
    const covered = (g: G) =>
      !g.contactRestricted &&
      isRestrictedContact({ name: `${g.firstName ?? ''} ${g.lastName ?? ''}`, phone: g.phone, email: g.email, contactId: g.contactId }, marked)
    return s.guardians.some(covered) ? { ...s, guardians: s.guardians.map((g) => (covered(g) ? { ...g, contactRestricted: true } : g)) } : s
  })
}
