/** A residence head's day from their own residences' stays and passes. */
export interface PassFacts {
  leaveId: string
  studentId: string
  studentName?: string
  residenceId: string
  status: string
  destination?: string
  reason: string
  expectedOut: string
  expectedReturn: string
}

/** Asked for and not answered, soonest first. */
export const passesAsked = <T extends PassFacts>(passes: readonly T[]) =>
  passes.filter((p) => p.status === 'requested').sort((a, b) => a.expectedOut.localeCompare(b.expectedOut))

/** Out of the residence now, the first due back first. */
export const passesOut = <T extends PassFacts>(passes: readonly T[]) =>
  passes.filter((p) => p.status === 'out').sort((a, b) => a.expectedReturn.localeCompare(b.expectedReturn))

/** Who is left to count tonight: everyone who lives here, less those out on a pass. */
export function toCount(stays: readonly { studentId: string; residenceId: string }[], out: readonly { studentId: string }[], residenceIds: ReadonlySet<string>) {
  const gone = new Set(out.map((p) => p.studentId))
  const here = stays.filter((s) => residenceIds.has(s.residenceId))
  return { count: here.filter((s) => !gone.has(s.studentId)).length, out: here.filter((s) => gone.has(s.studentId)).length, live: here.length }
}
