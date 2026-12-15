import { usePermission } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useStudentAccounts } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { ConfirmSheet } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface RemoveStudentDialogProps {
  studentId: string
  name: string
  schoolId: string
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function RemoveStudentDialog({
  studentId,
  name,
  schoolId,
  busy,
  onCancel,
  onConfirm,
}: RemoveStudentDialogProps) {
  const { t } = useAcademicsI18n()
  const canViewBilling = usePermission('view', 'billing', schoolId || undefined)
  const accounts = useStudentAccounts(canViewBilling && schoolId ? schoolId : '', { studentId })
  const { formatWhole } = useCurrency({
    ...SYSTEM_DEFAULTS,
    currency: 'NPR',
    ...getSchoolContext().resolvedSettings,
  })

  const account = accounts.data?.find((a) => a.studentId === studentId)
  const owed = account && typeof account.balance === 'number' && account.balance > 0 ? account.balance : 0

  return (
    <ConfirmSheet
      open
      tone="danger"
      title={t('school.students.remove.title', { name })}
      body={
        owed > 0 ? (
          <>
            <span>{t('school.students.remove.body')}</span>
            <span className="mt-2 block rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
              {t('school.students.remove.balanceWarning', { amount: formatWhole(owed) })}
            </span>
          </>
        ) : (
          t('school.students.remove.body')
        )
      }
      confirmLabel={t('school.students.remove.confirm')}
      cancelLabel={t('school.students.leave.cancel')}
      busy={busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
