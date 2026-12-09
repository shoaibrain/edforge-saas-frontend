/**
 * Who reaches `/calendar` and which layers they see (#717 CA-01, CA-06), and
 * each person's layer choices per school.
 *
 * v1 layer rules follow the reads behind them, not the plan's target
 * (BE-PERM-0): closures come from the academics school-calendar ledger, which
 * the server serves under `attendance:view`, so a person without it (an
 * Accountant, a Nurse) does not get the layer even though they hold
 * `calendar:view`. Terms and exam weeks are for staff only (plan §3.1).
 * Fee due dates (`billing:view`) and staff leave (staff only) come with the
 * same ledger read (R4B-9), so they also need `attendance:view`.
 */
import type { Action, Resource } from '@edforge/abac'
import type { CalendarRole } from '@edforge/ui'
import { LAYER_IDS, type LayerId } from './search'

export const LAYER_ROLE: Record<LayerId, CalendarRole> = {
  events: 'event',
  closures: 'closure',
  terms: 'exam',
  staff: 'staff',
  fees: 'fee',
  leave: 'leave',
}

/** The layer list's groups: what the school holds, and finance and people. */
export const LAYER_GROUP: Record<LayerId, 'school' | 'other'> = {
  events: 'school',
  closures: 'school',
  terms: 'school',
  staff: 'school',
  fees: 'other',
  leave: 'other',
}

interface LayerRule {
  needs: ReadonlyArray<readonly [Action, Resource]>
  staffOnly?: boolean
}

export const LAYER_RULES: Record<LayerId, LayerRule> = {
  events: { needs: [['view', 'calendar']] },
  closures: { needs: [['view', 'calendar'], ['view', 'attendance']] },
  terms: { needs: [['view', 'calendar']], staffOnly: true },
  staff: { needs: [['view', 'calendar']] },
  fees: { needs: [['view', 'calendar'], ['view', 'attendance'], ['view', 'billing']], staffOnly: true },
  leave: { needs: [['view', 'calendar'], ['view', 'attendance']], staffOnly: true },
}

export function permittedLayers(
  check: (action: Action, resource: Resource) => boolean,
  portalOnly: boolean,
): LayerId[] {
  return LAYER_IDS.filter((id) => {
    const rule = LAYER_RULES[id]
    if (rule.staffOnly && portalOnly) return false
    return rule.needs.every(([action, resource]) => check(action, resource))
  })
}

export function layerStorageKey(userId: string, schoolId: string): string {
  return `edforge.calendar.layers.${userId}.${schoolId}`
}

export function readStoredLayers(userId: string, schoolId: string): LayerId[] | null {
  try {
    const raw = window.localStorage.getItem(layerStorageKey(userId, schoolId))
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return LAYER_IDS.filter((id) => parsed.includes(id))
  } catch {
    return null
  }
}

export function writeStoredLayers(userId: string, schoolId: string, layers: readonly LayerId[]): void {
  try {
    window.localStorage.setItem(layerStorageKey(userId, schoolId), JSON.stringify(layers))
  } catch {
    // Private mode or a full store: the choice lasts for this visit only.
  }
}

/** The layers shown: the URL's, else the stored choice, else every permitted layer; never one the person can't read. */
export function visibleLayers(
  fromUrl: readonly LayerId[] | null,
  stored: readonly LayerId[] | null,
  permitted: readonly LayerId[],
): LayerId[] {
  const chosen = fromUrl ?? stored ?? permitted
  return permitted.filter((id) => chosen.includes(id))
}
