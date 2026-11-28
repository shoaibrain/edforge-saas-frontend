/**
 * StaffRoleBadge Component
 *
 * Displays staff role with color coding.
 * Leadership roles (principal, vice_principal) are highlighted.
 * Uses i18n for role labels via the 'people' namespace.
 */

import type { StaffRole } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { StatusBadge } from '@edforge/ui'

// Map snake_case StaffRole values to camelCase i18n keys
const ROLE_I18N_KEY: Record<string, string> = {
  vice_principal: 'vicePrincipal',
  admin_staff: 'adminStaff',
  support_staff: 'supportStaff',
  it_staff: 'itStaff',
}

/** Get the i18n key for a role (handles snake_case → camelCase mapping) */
export function getRoleI18nKey(role: string): string {
  return ROLE_I18N_KEY[role] || role
}

const LEADERSHIP_ROLES: Set<StaffRole> = new Set(['principal', 'vice_principal'])

export function StaffRoleBadge({ role }: { role: StaffRole }) {
  const { t } = useTranslation('people')
  const label = t(`roles.${getRoleI18nKey(role)}`, { defaultValue: role })

  return (
    <StatusBadge tone={LEADERSHIP_ROLES.has(role) ? 'info' : 'neutral'}>{label}</StatusBadge>
  )
}

