/**
 * AccessChip — a staff member's system access, from the server's `accessStatus`.
 * Drawn as a status word (SK-1).
 */

import { useTranslation } from '@edforge/i18n'
import { StatusWord, type StatusWordTone } from '@edforge/ui'
import { ACCESS_LABEL_KEY, type StaffAccess } from '../../lib/staff-access'

const ACCESS_TONE: Record<StaffAccess, StatusWordTone> = {
  active: 'success',
  invited: 'info',
  disabled: 'danger',
  none: 'neutral',
  unknown: 'neutral',
}

export function AccessChip({ status }: { status: StaffAccess }) {
  const { t } = useTranslation('people')
  return <StatusWord tone={ACCESS_TONE[status] ?? 'neutral'} label={t(ACCESS_LABEL_KEY[status] ?? ACCESS_LABEL_KEY.unknown)} />
}
