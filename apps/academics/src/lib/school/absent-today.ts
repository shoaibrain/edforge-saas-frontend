/**
 * Students, preset "Absent today" (design v2 students/list, state absent-today):
 * who is out this morning, what home has said, and the guardian to call; then
 * who came in late.
 */

import { registerTaken } from '@edforge/api-client/register-taken'
import type { LeaveWord } from '@edforge/api-client/hooks'

export interface AbsenceRecord {
  studentId: string
  status: string
  excuseReason?: string
  notes?: string
  /** "09:36" on the school's clock. */
  checkInTime?: string
  guardianContact?: { name: string | null; phone: string | null } | null
}

export interface Absence {
  /** What was recorded about why; null when nobody has said. */
  word: string | null
  /** Marked excused with no words. */
  excused: boolean
  /** Leave the family asked for today, when nothing is recorded. */
  leave?: LeaveWord
  /** The leave requests couldn't be read, so "no word from home" can't be said. */
  unsure?: boolean
  /** Came in late and was not marked out at all; `at` is when, where it was recorded. */
  late?: { at: string | null }
  guardian: { name: string | null; phone: string | null } | null
}

export function absencesByStudent(
  records: readonly AbsenceRecord[],
  leave: { certain: boolean; by: ReadonlyMap<string, LeaveWord> } = { certain: true, by: new Map() },
): Map<string, Absence> {
  const out = new Map<string, Absence>()
  const late = new Map<string, Absence>()
  for (const r of records) {
    const guardian = r.guardianContact ?? null
    if (r.status === 'late' || r.status === 'tardy') {
      // The first time they came in, across the periods that marked them.
      const at = [late.get(r.studentId)?.late?.at, r.checkInTime].filter((t): t is string => !!t).sort()[0] ?? null
      late.set(r.studentId, { word: null, excused: false, late: { at }, guardian })
      continue
    }
    const word = r.excuseReason?.trim() || r.notes?.trim() || null
    const asked = word ? undefined : leave.by.get(r.studentId)
    out.set(r.studentId, { word, excused: !word && r.status === 'excused', ...(asked && { leave: asked }), ...(!leave.certain && { unsure: true }), guardian })
  }
  return new Map([...late, ...out])
}

/** Nobody has said why: the call to make. */
export const noWord = (a: Absence) => !a.late && !a.word && !a.excused && !a.leave

/**
 * The guardian a list row names and whose number it may offer: the primary, else
 * the first, leaving out any marked no contact (the server's own choice). With
 * none left the name stays and no number is offered.
 */
export function listGuardian<G extends { isPrimary?: boolean; contactRestricted?: boolean }>(guardians: readonly G[] | undefined): { guardian: G | undefined; mayCall: boolean } {
  const all = guardians ?? []
  const pick = (list: readonly G[]) => list.find((g) => g.isPrimary) ?? list[0]
  const open = pick(all.filter((g) => !g.contactRestricted))
  return { guardian: open ?? pick(all), mayCall: !!open || all.length === 0 }
}

/** A number to dial; null for a missing or masked one. */
export function telHref(phone: string | null | undefined): string | null {
  if (!phone || /[•*x]/i.test(phone)) return null
  const digits = phone.replace(/[^\d+]/g, '')
  return digits.replace(/\D/g, '').length >= 7 ? `tel:${digits}` : null
}

interface DaySection {
  sectionId: string
  isComplete: boolean
  expected?: boolean
  keepsDailyRegister?: boolean
  recordedCount?: number
}

/** The classes due to take attendance today, those of them that haven't, and whether anything is saved at all. */
export function attendanceTaken(sections: readonly DaySection[]): { due: number; waiting: string[]; started: boolean } {
  const due = sections.filter((s) => (s.expected ?? s.keepsDailyRegister) !== false)
  return { due: due.length, waiting: due.filter((s) => !registerTaken(s)).map((s) => s.sectionId), started: sections.some((s) => !!s.recordedCount) }
}
