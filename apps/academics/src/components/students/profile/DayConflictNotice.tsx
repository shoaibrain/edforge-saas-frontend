import { toast } from 'sonner'
import { AlertTriangle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { formatSchoolDate } from '@edforge/date-utils'
import type { AttendanceRecord, ResolveSchoolDayParams } from '../../../services/academics.service'
import { useResolveSchoolDay } from '../../../hooks/useAttendance'

interface Props {
  record: AttendanceRecord
  studentId: string
  schoolId: string
}

export function DayConflictNotice({ record, studentId, schoolId }: Props) {
  const { t, i18n } = useTranslation('academics')
  const resolve = useResolveSchoolDay(record.date, studentId)
  const date = formatSchoolDate(record.date, 'monthDay', { language: i18n?.language })

  const choose = (resolution: ResolveSchoolDayParams['resolution']) => {
    resolve.mutate(
      { schoolId, resolution, expectedVersion: record.version ?? 0 },
      {
        onError: (err) =>
          toast.error(readApiError(err).status === 409 ? t('attendance.conflict.stale') : t('attendance.conflict.failed')),
      },
    )
  }

  return (
    <div role="alert" className="mt-3 p-3 rounded-lg bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border))]">
      <p className="text-sm font-medium text-[rgb(var(--state-warning-fg))] flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
        {t('attendance.conflict.title', { date })}
      </p>
      <p className="text-xs text-text-secondary mt-1">{t('attendance.conflict.body')}</p>
      <div className="flex flex-wrap gap-2 mt-2">
        <button type="button" disabled={resolve.isPending} onClick={() => choose('keep_direct')} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border-secondary hover:bg-surface-secondary disabled:opacity-50">
          {t('attendance.conflict.keep')}
        </button>
        <button type="button" disabled={resolve.isPending} onClick={() => choose('use_sections')} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border-secondary hover:bg-surface-secondary disabled:opacity-50">
          {t('attendance.conflict.use')}
        </button>
      </div>
    </div>
  )
}

export function DayConflictNotices({ records, studentId, schoolId }: { records: AttendanceRecord[] | undefined; studentId: string; schoolId: string }) {
  const on = useAcadFlag('acadAttendanceConflictResolve')
  const canEdit = usePermission('edit', 'attendance')
  if (!on || !canEdit || !schoolId || !records) return null
  const conflicts = records.filter((r) => r.legacyConflict === 'DIRECT_WITH_SECTIONS' && r.version !== undefined)
  return (
    <>
      {conflicts.map((r) => (
        <DayConflictNotice key={r.date} record={r} studentId={studentId} schoolId={schoolId} />
      ))}
    </>
  )
}
