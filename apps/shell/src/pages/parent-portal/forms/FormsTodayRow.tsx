/**
 * The family's way in to forms from Today: one row naming how many wait for an
 * answer, only while the school's acadGuardianForms switch is on.
 */
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useFeature } from '@edforge/api-client/features'
import { guardianFormKeys, listGuardianForms } from '@edforge/api-client/school-life'
import { GroupedList, ListRow } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { splitForms } from './forms-model'

export function FormsTodayRow({ schoolId: fallbackSchoolId }: { schoolId?: string }) {
  const { t, i18n } = useTranslation('portal')
  const on = useFeature('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? fallbackSchoolId ?? ''
  const list = useQuery({ queryKey: guardianFormKeys.list(schoolId, 'Parent'), queryFn: () => listGuardianForms(schoolId, 'Parent'), enabled: on && !!schoolId, staleTime: 30_000 })
  const waiting = splitForms(list.data?.items ?? []).toAnswer.length
  if (!on || !waiting) return null
  return (
    <GroupedList aria-label={t('forms.pageTitle')}>
      <ListRow icon={ClipboardCheck} title={t('forms.todayRow', { count: waiting, n: localDigits(String(waiting), i18n.language) })} subtitle={t('forms.todayRowSub')} href="/parent-portal/forms" />
    </GroupedList>
  )
}
