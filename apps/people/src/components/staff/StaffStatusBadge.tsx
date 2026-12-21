/**
 * StaffStatusBadge Component
 *
 * Displays employment status as a status word (SK-1).
 * Uses i18n for status labels via the 'people' namespace.
 */

import type { EmploymentStatus } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { StatusWord, type StatusWordTone } from '@edforge/ui'

// Map snake_case EmploymentStatus to camelCase i18n keys
const STATUS_I18N_KEY: Record<string, string> = {
  on_leave: 'onLeave',
}

/** Get the i18n key for a status (handles snake_case → camelCase mapping) */
function getStatusI18nKey(status: string): string {
  return STATUS_I18N_KEY[status] || status
}

/** One tone per status on every width (S13-02, audit §10.3): suspended is danger, on leave neutral, as on the phone. */
export const STATUS_TONE: Record<EmploymentStatus, StatusWordTone> = {
  active: 'success',
  on_leave: 'neutral',
  suspended: 'danger',
  terminated: 'danger',
  retired: 'neutral',
  resigned: 'neutral',
}

export function StaffStatusBadge({ status }: { status: EmploymentStatus }) {
  const { t } = useTranslation('people')
  const tone = STATUS_TONE[status] ?? 'success'
  const label = t(`employmentStatus.${getStatusI18nKey(status)}`, { defaultValue: status })

  return <StatusWord tone={tone} label={label} />
}
