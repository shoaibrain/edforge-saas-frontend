/**
 * Add staff's job chips, the name as the record takes it, and how the classes
 * read. Used by AddStaffPage and its parts only.
 */
import type { StaffRole } from '@aibrains/shared-types'
import { classLabelOf } from '../../lib/people/staff-directory'
import type { SectionLite } from '../../lib/people/types'

/**
 * The job chips, and what each one saves on the staff record: the drawn ones
 * under their drawn words, then each job the server takes that none of them
 * saves. `titled` writes the chip's word as the job title too.
 */
export const JOB_CHIPS = [
  { key: 'teacher', role: 'teacher', titled: false, drawn: true },
  { key: 'office', role: 'admin_staff', titled: false, drawn: true },
  { key: 'care', role: 'support_staff', titled: true, drawn: true },
  { key: 'driver', role: 'transport_crew', titled: true, drawn: true },
  { key: 'busAide', role: 'transport_crew', titled: true, drawn: true },
  { key: 'leadership', role: 'vice_principal', titled: false, drawn: true },
  { key: 'principal', role: 'principal', titled: false, drawn: false },
  { key: 'substitute', role: 'substitute', titled: false, drawn: false },
  { key: 'counselor', role: 'counselor', titled: false, drawn: false },
  { key: 'nurse', role: 'nurse', titled: false, drawn: false },
  { key: 'librarian', role: 'librarian', titled: false, drawn: false },
  { key: 'itStaff', role: 'it_staff', titled: false, drawn: false },
  { key: 'contractor', role: 'contractor', titled: false, drawn: false },
] as const satisfies ReadonlyArray<{ key: string; role: StaffRole; titled: boolean; drawn: boolean }>

export type JobChipKey = (typeof JOB_CHIPS)[number]['key']

/** "Joanna Anne Bailey": the first word, the last word, and what is between them. */
export function splitName(full: string): { firstName: string; middleName: string; lastSurname: string } {
  const words = full.trim().split(/\s+/).filter(Boolean)
  return {
    firstName: words[0] ?? '',
    middleName: words.slice(1, -1).join(' '),
    lastSurname: words.length > 1 ? words[words.length - 1]! : '',
  }
}

/** "11 B", or "11 B · Physics" when more than one of these classes reads the same. */
export function classNames(sections: readonly SectionLite[]): Map<string, string> {
  const shared = new Map<string, number>()
  for (const s of sections) shared.set(classLabelOf(s), (shared.get(classLabelOf(s)) ?? 0) + 1)
  return new Map(
    sections.map((s) => {
      const label = classLabelOf(s)
      return [s.sectionId, (shared.get(label) ?? 0) > 1 && s.courseName && s.courseName !== label ? `${label} · ${s.courseName}` : label]
    }),
  )
}

/** The classes of the subject typed, or every class when none is named for it. */
export function classesFor(sections: readonly SectionLite[], subject: string): readonly SectionLite[] {
  const wanted = subject.trim().toLowerCase()
  const matching = wanted ? sections.filter((s) => s.courseName?.trim().toLowerCase() === wanted) : []
  return matching.length ? matching : sections
}
