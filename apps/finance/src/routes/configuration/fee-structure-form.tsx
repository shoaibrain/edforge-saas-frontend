/**
 * New fee (/finance/configuration/fee-structures/new) and Edit fee
 * (/finance/configuration/fee-structures/:feeId/edit), Wave 3 H6. Edit finds
 * the fee among the school's fee structures, which the list already loads.
 * Change price (/finance/configuration/fee-structures/:feeId/price) is H7.
 */
import { useParams } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useFeeStructures } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { FeeSetupOnly } from '../../lib/money/FeeSetupOnly'
import { FeeFormPage } from '../../components/configuration/fee-form/FeeFormPage'
import { PriceChangePage } from '../../components/configuration/price-change/PriceChangePage'

export function NewFeePage() {
  return <FeeSetupOnly><FeeFormPage /></FeeSetupOnly>
}

function useFee() {
  const { feeId } = useParams({ strict: false }) as { feeId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const fees = useFeeStructures(schoolId)
  return { ready: fees.isSuccess, fee: fees.data?.find((f) => f.id === feeId) }
}

export function PriceFeePage() {
  return <FeeSetupOnly><PriceFee /></FeeSetupOnly>
}

function PriceFee() {
  const { t } = useTranslation('payments')
  const { ready, fee } = useFee()
  if (!ready) return <p role="status" className="p-6 text-sm text-[rgb(var(--text-secondary))]">{t('feeForm.loading')}</p>
  if (!fee) return <p className="p-6 text-sm text-[rgb(var(--text-secondary))]">{t('feeForm.notFound')}</p>
  return <PriceChangePage key={fee.id} fee={fee} />
}

export function EditFeePage() {
  return <FeeSetupOnly><EditFee /></FeeSetupOnly>
}

function EditFee() {
  const { t } = useTranslation('payments')
  const { feeId } = useParams({ strict: false }) as { feeId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const fees = useFeeStructures(schoolId)
  const fee = fees.data?.find((f) => f.id === feeId)
  if (!fees.isSuccess) return <p role="status" className="p-6 text-sm text-[rgb(var(--text-secondary))]">{t('feeForm.loading')}</p>
  if (!fee) return <p className="p-6 text-sm text-[rgb(var(--text-secondary))]">{t('feeForm.notFound')}</p>
  return <FeeFormPage key={fee.id} fee={fee} />
}
