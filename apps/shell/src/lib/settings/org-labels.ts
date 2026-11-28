/**
 * The tenant's words for the Ed-Fi education organizations (DR-002, N1).
 * One map, so a decision on N1 is one change: PABSON's local agency reads
 * "District" (as on the boards) until N1 is decided; "Municipality" is the
 * recommendation in the proposal.
 */
export type OrgLabelKey = 'authority' | 'local' | 'localPlural' | 'addLocal' | 'noLocal' | 'group' | 'groupPlural'

const PABSON: Record<OrgLabelKey, string> = {
  authority: 'orgLabels.pabson.authority',
  local: 'orgLabels.pabson.local',
  localPlural: 'orgLabels.pabson.localPlural',
  addLocal: 'orgLabels.pabson.addLocal',
  noLocal: 'orgLabels.pabson.noLocal',
  group: 'orgLabels.pabson.group',
  groupPlural: 'orgLabels.pabson.groupPlural',
}

const GENERIC: Record<OrgLabelKey, string> = {
  authority: 'orgLabels.generic.authority',
  local: 'orgLabels.generic.local',
  localPlural: 'orgLabels.generic.localPlural',
  addLocal: 'orgLabels.generic.addLocal',
  noLocal: 'orgLabels.generic.noLocal',
  group: 'orgLabels.generic.group',
  groupPlural: 'orgLabels.generic.groupPlural',
}

/** i18n keys (namespace `settings`) for the archetype's organization words. */
export function orgLabelKeys(isPabson: boolean): Record<OrgLabelKey, string> {
  return isPabson ? PABSON : GENERIC
}
