/**
 * Take a payment: one counter for a child or a family.
 * `?studentId=` opens on a child, `?familyId=` on a family,
 * `?invoiceId=&amount=` on one invoice with the amount typed. Phones get the
 * one-screen counter (#717 spec §5.2) on the same URL and the same rules.
 */
import { useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { NoAccess, useIsPhone } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { TakePaymentPage } from '../../../components/billing/take-payment/TakePaymentPage'
import { PhoneCounter } from '../../../components/billing/take-payment/PhoneCounter'
import type { PaySearch } from '../../../components/billing/take-payment/useTakePayment'

export default function RecordPaymentPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as PaySearch
  const isPhone = useIsPhone()
  const can = useCanMoney(schoolId)
  if (!schoolId) return <p className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('takePayment.selectSchool')}</p>
  if (!can('take-payment')) return <NoAccess />
  return isPhone ? <PhoneCounter key={schoolId} schoolId={schoolId} search={search} /> : <TakePaymentPage key={schoolId} schoolId={schoolId} search={search} />
}
