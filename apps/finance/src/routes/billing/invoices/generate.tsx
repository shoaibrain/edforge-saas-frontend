/**
 * Bill students: one page for one child, a family, grades or any mix.
 * `?mode=batch` from old links is ignored; `?studentId=` opens on that child.
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { BillStudentsPage } from '../../../components/billing/bill/BillStudentsPage'

export default function GenerateInvoicesPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as { studentId?: string }
  const studentName = useCarriedName()
  if (!schoolId) return <p className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('bill.selectSchool')}</p>
  return <BillStudentsPage key={schoolId} schoolId={schoolId} initial={search.studentId ? { studentId: search.studentId, studentName } : undefined} />
}
