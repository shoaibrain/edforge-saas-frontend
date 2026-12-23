/**
 * Today on the locked v2 design (place `today`, /home). The shell renders this
 * page for the personas in `roles` when the v2 switch is on (dock lane, G-2);
 * every other persona keeps the live page. A lens joins `roles` only once it
 * is built and passes its design checks.
 */
import type { Persona } from '@edforge/abac'

export const roles: readonly Persona[] = []

export default function TodayV2() {
  return null
}
