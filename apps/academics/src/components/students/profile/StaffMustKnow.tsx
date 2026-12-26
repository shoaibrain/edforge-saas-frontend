import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { getHealthAlert } from '../../../services/health-alert.service'
import { useActiveSchoolId } from '../../../stores/app.store'

/**
 * The short alert line for this student. Nothing is drawn when there is no
 * line: that is not the same as knowing there is none.
 */
export function StaffMustKnow({ schoolId: recordSchoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t } = useTranslation('academics')
  // The school being worked in, not the student's main one: the server answers staff for theirs.
  const schoolId = useActiveSchoolId() || recordSchoolId
  const { data, isError, refetch } = useQuery({
    queryKey: ['students', 'health-alert', schoolId, studentId],
    queryFn: () => getHealthAlert(schoolId, studentId),
  })

  if (!data && !isError) return null

  return (
    <section>
      <h3 className="text-sm font-semibold text-text-primary mb-3">{t('studentProfile.staffMustKnow.title')}</h3>
      {data ? (
        <>
          <p className="text-sm text-text-primary">{data.alert}</p>
          {(data.source === 'record' || data.updatedByName) && (
            <p className="text-xs text-text-tertiary mt-1">
              {data.source === 'record' ? t('studentProfile.staffMustKnow.fromRecord') : data.updatedByName}
            </p>
          )}
        </>
      ) : (
        <p role="alert" className="text-sm text-text-secondary">
          {t('studentProfile.staffMustKnow.loadFailed')}{' '}
          <button type="button" onClick={() => void refetch()} className="text-accent-primary hover:underline">
            {t('studentProfile.staffMustKnow.retry')}
          </button>
        </p>
      )}
    </section>
  )
}
