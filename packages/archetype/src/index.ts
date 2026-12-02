/**
 * @edforge/archetype — public surface.
 *
 * Frontend home of the Governance-Body Archetype Framework registry.
 * Workspace-private, tenant-app only — never imported by AdminWeb (separate
 * repo, CRA/webpack, workspace-only-in-Docker trap).
 */

export type {
  ArchetypeUiProfile,
  IdentifierSpec,
  IdentifierFormat,
  EntityKind,
  AddressVariant,
  CalendarSystem,
  ArchetypeFeatureMatrix,
  FieldRequirement,
  FeatureField,
  AllowedValueControl,
} from './types'

export {
  getArchetypeProfile,
  getIdentifierSpec,
  getArchetypeFeatureMatrix,
  fieldRequirement,
  allowedValuesFor,
  ARCHETYPE_REGISTRY,
  REGISTERED_ARCHETYPES,
  ENTITY_KINDS,
  FEATURE_FIELDS,
  ALLOWED_VALUE_CONTROLS,
} from './registry'

export {
  resolveIdentifier,
  serializeIdentifier,
  type ResolvedIdentifier,
  type IdentifierContext,
} from './resolveIdentifier'

// React layer (GF1c)
export { useArchetypeIdentifier } from './components/useArchetypeIdentifier'
export { EntityIdDisplay, type EntityIdDisplayProps } from './components/EntityIdDisplay'
export { UuidBadge, type UuidBadgeProps } from './components/UuidBadge'
