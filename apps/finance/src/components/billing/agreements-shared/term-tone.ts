export type TermTone = 'in_force' | 'ending' | 'draft' | 'ended'

export function termTone(standing: string, ending: boolean): TermTone {
  if (standing === 'draft') return 'draft'
  if (standing === 'ended') return 'ended'
  return ending ? 'ending' : 'in_force'
}
