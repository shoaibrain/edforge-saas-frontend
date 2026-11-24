/**
 * AccessChip — a staff member's system access, from the server's `accessStatus`.
 * Built on the shared StatusBadge primitive (theme-aware, no inline styles).
 */

import { useTranslation } from '@edforge/i18n'
import { StatusBadge, type StatusTone } from '@edforge/ui'
import { ACCESS_LABEL_KEY, type StaffAccess } from '../../lib/staff-access'

const ACCESS_TONE: Record<StaffAccess, StatusTone> = {
  active: 'success',
  invited: 'info',
  disabled: 'danger',
  none: 'neutral',
  unknown: 'neutral',
}

export function AccessChip({ status }: { status: StaffAccess }) {
  const { t } = useTranslation('people')
  return (
    <StatusBadge tone={ACCESS_TONE[status] ?? 'neutral'} dot>
      {t(ACCESS_LABEL_KEY[status] ?? ACCESS_LABEL_KEY.unknown)}
    </StatusBadge>
  )
}
