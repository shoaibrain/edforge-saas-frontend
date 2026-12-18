/**
 * The school's family forms (gap 4, "forms/compose", list state): drafts, forms
 * out for answers and closed ones, with a way to make a new one. Gated on
 * acadGuardianForms; reached from Today › Needs you and Messages.
 */
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { guardianFormKeys, listGuardianForms, type GuardianForm } from '@edforge/api-client/school-life'
import { Button, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, ListRow, MobilePageFrame, StatusWord } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useCanMakeForms } from './use-can-make-forms'

export default function FormsListPage() {
  const { t, i18n } = useTranslation('academics')
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadGuardianForms')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const list = useQuery({ queryKey: guardianFormKeys.list(schoolId, 'Staff'), queryFn: () => listGuardianForms(schoolId, 'Staff'), enabled: on && !!schoolId, staleTime: 30_000 })
  const items = list.data?.items ?? []
  const group = (s: GuardianForm['status']) => items.filter((f) => f.status === s).sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const canMake = useCanMakeForms(schoolId)
  const navigate = useNavigate()
  const title = t('forms.list.pageTitle')
  const make = !canMake ? undefined : (
    <Button className="min-h-11 self-start" onClick={() => void navigate({ to: '/academics/forms/new' })}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('forms.list.make')}
    </Button>
  )
  const row = (f: GuardianForm) => (
    <ListRow
      key={f.formId}
      title={f.title}
      subtitle={f.status === 'draft' ? t('forms.list.draftSub') : t('forms.list.dueSub', { day: formatSchoolDate(f.dueDate, 'weekday', { language: i18n.language }) })}
      badge={<StatusWord tone={f.status === 'published' ? 'success' : 'neutral'} label={t(`forms.status.${f.status}`)} />}
      href={f.status === 'draft' ? `/academics/forms/${f.formId}` : `/academics/forms/${f.formId}/responses`}
    />
  )

  let body: React.ReactNode
  if (switches.status === 'loading' || (on && list.isLoading)) body = <GroupedListSkeleton rows={3} label={title} />
  else if (!on) body = <p className="m-0 max-w-prose text-base text-[rgb(var(--text-secondary))]">{t('forms.off')}</p>
  else if (list.isError) body = <ErrorState size="card" title={title} action={<Button variant="secondary" onClick={() => void list.refetch()}>{t('forms.tryAgain')}</Button>} />
  else if (!items.length) body = <EmptyState icon={<ClipboardCheck aria-hidden="true" />} title={t('forms.list.emptyTitle')} description={t(canMake ? 'forms.list.emptyBody' : 'forms.list.emptyBodyRead')} action={make} />
  else
    body = (
      <div className="flex flex-col gap-6">
        {make}
        {group('published').length > 0 && <GroupedList header={t('forms.list.out')}>{group('published').map(row)}</GroupedList>}
        {group('draft').length > 0 && <GroupedList header={t('forms.list.drafts')}>{group('draft').map(row)}</GroupedList>}
        {group('closed').length > 0 && <GroupedList header={t('forms.list.closed')}>{group('closed').map(row)}</GroupedList>}
      </div>
    )

  return (
    <MobilePageFrame
      title={title}
      chrome="pushed"
      back={{ label: t('forms.list.back'), href: '/academics' }}
      desktopHeader={
        <div className="mx-auto w-full max-w-3xl px-6 pt-6">
          <h1 className="ef-display m-0 text-3xl text-[rgb(var(--text-primary))]">{title}</h1>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-6 pt-2 md:px-6 md:pt-4">{body}</div>
    </MobilePageFrame>
  )
}
