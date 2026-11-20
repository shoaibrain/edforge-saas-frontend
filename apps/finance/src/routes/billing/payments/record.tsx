/**
 * Take a payment: one counter for a child or a family.
 * `?studentId=&studentName=` opens on a child, `?familyId=` on a family,
 * `?invoiceId=&amount=` on one invoice with the amount typed.
 */
import { useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { TakePaymentPage } from '../../../components/billing/take-payment/TakePaymentPage'
import type { PaySearch } from '../../../components/billing/take-payment/useTakePayment'

export default function RecordPaymentPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as PaySearch
  if (!schoolId) return <p className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('takePayment.selectSchool')}</p>
  return <TakePaymentPage key={schoolId} schoolId={schoolId} search={search} />
}
