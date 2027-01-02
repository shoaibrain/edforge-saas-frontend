import { getGradeLevelLabel, type PublicInquirySubmitDto } from '@aibrains/shared-types'

export interface Draft {
  givenName: string
  familyName: string
  dateOfBirth: string
  grade: string
  name: string
  phone: string
  relation: string
  email: string
  note: string
  /** The field people never see. */
  website: string
}

export const EMPTY: Draft = { givenName: '', familyName: '', dateOfBirth: '', grade: '', name: '', phone: '', relation: '', email: '', note: '', website: '' }

export const RELATIONS = ['Mother', 'Father', 'Grandparent', 'Other'] as const

export const gradeName = (code: string) => (/^\d+$/.test(code) ? `Grade ${Number(code)}` : getGradeLevelLabel(code))

export type Problems = Partial<Record<string, string>>

/** Keyed by the server's own field paths, so its refusals land on the same fields. */
const MESSAGES: Record<string, string> = {
  'child.givenName': 'Write your child’s given name.',
  'child.familyName': 'Write your child’s family name.',
  'child.dateOfBirth': 'Check the date of birth.',
  gradeSought: 'Pick a grade.',
  'guardian.name': 'Write your name.',
  'guardian.phone': 'A phone number is 6 to 15 digits and can start with +.',
  'guardian.email': 'Check the email address.',
  note: 'Keep this to 1,000 characters.',
}

export const problemsFor = (fields: string[]): Problems => Object.fromEntries(fields.filter((f) => f in MESSAGES).map((f) => [f, MESSAGES[f]]))

export function check(d: Draft): Problems {
  const digits = d.phone.replace(/[\s().-]/g, '')
  const wrong = [
    !d.givenName.trim() && 'child.givenName',
    !d.familyName.trim() && 'child.familyName',
    !d.grade && 'gradeSought',
    !d.name.trim() && 'guardian.name',
    !/^\+?\d{6,15}$/.test(digits) && 'guardian.phone',
    !!d.email.trim() && !/^\S+@\S+\.\S+$/.test(d.email.trim()) && 'guardian.email',
  ]
  return problemsFor(wrong.filter((f): f is string => !!f))
}

export function bodyOf(d: Draft, elapsedMs: number): PublicInquirySubmitDto {
  const some = (v: string) => v.trim() || undefined
  return {
    child: { givenName: d.givenName.trim(), familyName: d.familyName.trim(), dateOfBirth: some(d.dateOfBirth) },
    gradeSought: d.grade,
    guardian: { name: d.name.trim(), phone: d.phone.trim(), email: some(d.email), relation: some(d.relation) },
    note: some(d.note),
    website: d.website,
    elapsedMs: Math.min(Math.max(0, Math.round(elapsedMs)), 86_400_000),
  }
}

/** How the drawing says how many things are left: "Two things to fix above". */
export const SPOKEN_COUNTS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight']
