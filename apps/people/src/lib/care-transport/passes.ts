/** Weekend passes: who is asking, who is leaving, who is out. */
import type { ResidentialLeaveResponseDto } from '@aibrains/shared-types'

/** Where a student's own ask stands with their family (edforge 2646); the published type lacks it. */
export const familyOf = (pass: ResidentialLeaveResponseDto) => (pass as { familyAgreement?: 'waiting' | 'agreed' | 'declined' }).familyAgreement

export interface PassGroups {
  asking: ResidentialLeaveResponseDto[]
  /** Agreed, not gone yet. */
  leaving: ResidentialLeaveResponseDto[]
  out: ResidentialLeaveResponseDto[]
}

export function groupPasses(passes: readonly ResidentialLeaveResponseDto[], residenceId: string): PassGroups {
  const own = passes.filter((p) => p.residenceId === residenceId)
  return {
    asking: own.filter((p) => p.status === 'requested'),
    leaving: own.filter((p) => p.status === 'approved').sort((a, b) => a.expectedOut.localeCompare(b.expectedOut)),
    out: own.filter((p) => p.status === 'out'),
  }
}

/** How many nights the pass spans, by the days written on it. */
export function nightsAway(out: string, back: string): number {
  return Math.round((Date.parse(back.slice(0, 10)) - Date.parse(out.slice(0, 10))) / 86_400_000)
}
