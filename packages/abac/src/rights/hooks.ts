import { useContext, useMemo } from 'react'
import { ABACContext } from '../hooks'
import type { KindId } from './kinds'
import { isMoneyApprover } from './money'
import { personasAt, type Persona, type PersonaFacts } from './personas'
import { canCreate, dockJob, moreActions, type RightsContext } from './rights'

/** Who the signed-in user is at the active school (or `schoolId`). */
export function usePersonas(facts?: PersonaFacts, schoolId?: string | null): Persona[] {
  const ctx = useContext(ABACContext)
  const school = schoolId ?? ctx?.activeSchoolId
  const { warden, driver, librarian } = facts ?? {}
  return useMemo(() => personasAt(ctx?.user, school, { warden, driver, librarian }), [ctx?.user, school, warden, driver, librarian])
}

export interface KindRightsView {
  canCreate: boolean
  job: ReturnType<typeof dockJob>
  more: string[]
}

/** The signed-in user's rights on one record of `kind` in `state`. */
export function useKindRights(
  kind: KindId,
  state?: string | null,
  options: Omit<RightsContext, 'personas'> & { facts?: PersonaFacts } = {},
): KindRightsView {
  const personas = usePersonas(options.facts)
  const { self, colleagueGroup, supervised } = options
  return useMemo(() => {
    const rc: RightsContext = { personas, self, colleagueGroup, supervised }
    return { canCreate: canCreate(kind, rc), job: dockJob(kind, state, rc), more: moreActions(kind, rc) }
  }, [kind, state, personas, self, colleagueGroup, supervised])
}

export function useIsMoneyApprover(schoolId?: string | null): boolean {
  const ctx = useContext(ABACContext)
  return isMoneyApprover(ctx?.user, schoolId ?? ctx?.activeSchoolId)
}
