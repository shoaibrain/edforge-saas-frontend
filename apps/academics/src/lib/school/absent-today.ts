/**
 * Students, preset "Absent today" (design v2 students/list, state absent-today):
 * who is out this morning, what home has said, and the guardian to call.
 */

export interface AbsenceRecord {
  studentId: string
  status: string
  excuseReason?: string
  notes?: string
  guardianContact?: { name: string | null; phone: string | null } | null
}

export interface Absence {
  /** What was recorded about why; null when nobody has said. */
  word: string | null
  /** Marked excused with no words. */
  excused: boolean
  guardian: { name: string | null; phone: string | null } | null
}

export function absencesByStudent(records: readonly AbsenceRecord[]): Map<string, Absence> {
  return new Map(
    records.map((r) => {
      const word = r.excuseReason?.trim() || r.notes?.trim() || null
      return [r.studentId, { word, excused: !word && r.status === 'excused', guardian: r.guardianContact ?? null }]
    }),
  )
}

/** Nobody has said why: the call to make. */
export const noWord = (a: Absence) => !a.word && !a.excused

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
}

/** The classes due to take attendance today, and those of them that haven't. */
export function attendanceTaken(sections: readonly DaySection[]): { due: number; waiting: string[] } {
  const due = sections.filter((s) => (s.expected ?? s.keepsDailyRegister) !== false)
  return { due: due.length, waiting: due.filter((s) => !s.isComplete).map((s) => s.sectionId) }
}
