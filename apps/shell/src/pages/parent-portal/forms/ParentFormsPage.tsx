/**
 * The family's forms (gap 4, "forms/answer", list state): what the school
 * asks them to answer, soonest due first, then what they've already sent.
 * Reached from Today; hidden while the school's acadGuardianForms switch is off.
 */
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { guardianFormKeys, listGuardianForms } from '@edforge/api-client/school-life'
import { Button, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, ListRow, MobilePageFrame, StatusWord } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { useParentPortal } from '../ParentPortalLayout'
import { splitForms } from './forms-model'

export default function ParentFormsPage() {
  const { t, i18n } = useTranslation('portal')
  const { activeChild } = useParentPortal()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? activeChild?.schoolId ?? ''
  const list = useQuery({ queryKey: guardianFormKeys.list(schoolId, 'Parent'), queryFn: () => listGuardianForms(schoolId, 'Parent'), enabled: on && !!schoolId, staleTime: 30_000 })
  const { toAnswer, answered } = splitForms(list.data?.items ?? [])
  const title = t('forms.pageTitle')
  const due = (iso: string) => formatSchoolDate(iso, 'weekday', { language: i18n.language })

  const row = (f: (typeof toAnswer)[number]) => {
    const owes = toAnswer.includes(f)
    return (
      <ListRow
        key={f.formId}
        title={f.title}
        subtitle={f.status === 'closed' ? t('forms.closed') : t('forms.answerBy', { day: due(f.dueDate) })}
        badge={<StatusWord tone={owes ? 'warning' : f.status === 'closed' ? 'neutral' : 'success'} label={owes ? t('forms.toAnswer') : f.status === 'closed' ? t('forms.closed') : t('forms.sent')} />}
        href={`/parent-portal/forms/${f.formId}`}
      />
    )
  }

  let body: React.ReactNode
  if (switches.status === 'loading' || (on && list.isLoading)) body = <GroupedListSkeleton rows={3} label={title} />
  else if (!on) body = <p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('forms.off')}</p>
  else if (list.isError) body = <ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void list.refetch()}>{t('forms.tryAgain')}</Button>} />
  else if (!toAnswer.length && !answered.length) body = <EmptyState icon={<ClipboardCheck aria-hidden="true" />} title={t('forms.emptyTitle')} description={t('forms.emptyBody')} />
  else
    body = (
      <div className="flex flex-col gap-6">
        {toAnswer.length > 0 && <GroupedList header={t('forms.toAnswerHeader')}>{toAnswer.map(row)}</GroupedList>}
        {answered.length > 0 && <GroupedList header={t('forms.answeredHeader')}>{answered.map(row)}</GroupedList>}
      </div>
    )

  return (
    <MobilePageFrame
      title={title}
      chrome="pushed"
      back={{ label: t('forms.backToday'), href: '/parent-portal' }}
      desktopHeader={
        <div className="mx-auto w-full max-w-2xl px-6 pt-6">
          <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
    </MobilePageFrame>
  )
}
