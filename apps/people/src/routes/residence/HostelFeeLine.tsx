/**
 * Giving a bed bills the family the residence's hostel fee, so it is said
 * before the person confirms. The amount shows to whoever may read fees.
 */
import { useFeeStructures } from '@edforge/finance-services'
import { useResidences } from '@edforge/api-client/hooks'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useSchoolSettings } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { ErrorState } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'

export function HostelFeeLine({ schoolId, residenceId }: { schoolId: string; residenceId: string }) {
  const { t } = useTranslation('people')
  const residences = useResidences(schoolId)
  // A residence that did not load may still charge a fee.
  if (residences.state === 'failed') return <ErrorState size="inline" title={t('rooms.feeUnchecked')} onRetry={residences.refetch} />
  const feeId = residences.data?.find((r) => r.residenceId === residenceId)?.hostelFeeStructureId
  return feeId ? <Fee schoolId={schoolId} feeId={feeId} /> : null
}

function Fee({ schoolId, feeId }: { schoolId: string; feeId: string }) {
  const { t } = useTranslation('people')
  const { format } = useCurrency({ ...SYSTEM_DEFAULTS, ...useSchoolSettings() })
  // Refused for a role that may not read fees: the plain sentence stands.
  const fee = useFeeStructures(schoolId).data?.find((f) => f.id === feeId || f.versionParentId === feeId)
  return (
    <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
      {fee ? t('rooms.feeAmount', { amount: format(fee.amount), frequency: t(`rooms.every.${fee.frequency}`, { defaultValue: '' }) }).replace(/\s+\./, '.') : t('rooms.feeAdded')}
    </p>
  )
}
