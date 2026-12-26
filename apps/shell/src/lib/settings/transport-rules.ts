/**
 * The school's transport rules (GET and PATCH /academics/transport/rules,
 * edforge#2666). Local shapes until shared-types publishes them.
 */
export const PAPERS = ['vehicle_registration', 'vehicle_inspection', 'vehicle_insurance', 'vehicle_permit', 'vehicle_other'] as const

/** The translation key of a paper: its type without the prefix, so no key reads as a plural form. */
export const paperKey = (paper: string) => `transportRules.papers.${paper.replace('vehicle_', '')}`

export interface Rules {
  busAideRequired: boolean | null
  womanAideWhereGirlsRide: boolean | null
  emptyBusCheckRequired: boolean | null
  stopWaitMinutes: number | null
  walkHomeFromGrade: string | null
  noCollectPlace: string | null
  missingToPrincipalMinutes: number | null
  afternoonChangeCutoff: string | null
  requiredPapers: string[] | null
  paperReminderDays: number | null
  nonStaffCrewTripLogin: boolean | null
}

export interface RulesView {
  schoolId: string
  rules: Rules
  updatedAt?: string
}

/** Only what differs from the saved rules is sent; null clears a rule. */
export function changedRules(saved: Rules, draft: Partial<Rules>): Partial<Rules> {
  return Object.fromEntries(
    Object.entries(draft).filter(([rule, value]) => JSON.stringify(value) !== JSON.stringify(saved[rule as keyof Rules])),
  ) as Partial<Rules>
}
