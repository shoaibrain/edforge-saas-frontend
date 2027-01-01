/** What a grade without a rule of its own uses: the server seeds the same from the archetype. */
import { getArchetypeDefaults } from '@aibrains/shared-types'

export interface Defaults {
  archetypeId: string
  passingThresholdPct: number
  minAttendancePct: number
}

export function archetypeDefaults(archetype: string | null): Defaults {
  try {
    const profile = getArchetypeDefaults(archetype ?? 'GENERIC')
    return { archetypeId: profile.archetype, ...profile.promotionDefaults }
  } catch {
    const generic = getArchetypeDefaults('GENERIC')
    return { archetypeId: generic.archetype, ...generic.promotionDefaults }
  }
}
