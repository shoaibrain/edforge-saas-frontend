/**
 * People › a person › Edit (/people/staff/$staffId/edit?from=): the Add staff
 * form in edit mode, filled from GET /staff/:id. `from` is the profile tab
 * Edit was opened from; Save and Cancel go back to it.
 */
import { Link, useParams, useSearch } from '@tanstack/react-router'
import { ArrowLeft, User } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { LoadingState, Skeleton } from '@edforge/ui'
import { useStaffDetail } from '../../hooks/useStaff'
import type { StaffEditSearch } from '../../lib/people'
import { StaffFormPage } from '../../components/add-staff/StaffFormPage'

export default function StaffEditPage() {
  const { t } = useTranslation('people')
  const { staffId } = useParams({ from: '/staff/$staffId/edit' })
  const { from } = useSearch({ strict: false }) as StaffEditSearch
  const { data: staff, isLoading } = useStaffDetail(staffId)

  if (isLoading) {
    return (
      <LoadingState size="page" className="p-6">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="mt-6 h-96 w-full rounded-2xl" />
      </LoadingState>
    )
  }
  if (!staff) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <div className="py-16 text-center">
          <User className="mx-auto mb-4 h-12 w-12 text-[rgb(var(--text-tertiary))] opacity-40" aria-hidden="true" />
          <h2 className="mb-2 text-lg font-semibold text-[rgb(var(--text-primary))]">{t('detail.notFound.title')}</h2>
          <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('detail.notFound.description')}</p>
          <Link to="/staff" className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--tint-ink))] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('profile.backToStaff')}
          </Link>
        </div>
      </div>
    )
  }
  // Keyed by the record so a different person never inherits the last one's form.
  return <StaffFormPage key={staff.staffId} mode="edit" staff={staff} from={from} />
}
