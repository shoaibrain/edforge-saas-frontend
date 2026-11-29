/**
 * Profile: someone on staff with no primary school assignment (older
 * records) has an empty Work tab and gets no role from their job. Fix puts
 * it back at their school with the job they hold, through the assignment
 * endpoints the Work tab already uses.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert } from '@edforge/ui'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useCreateAssignment, useUpdateAssignment } from '../../hooks'
import { jobKey } from '../../lib/people'
import { staffRefusal, type PrimaryRepair } from '../../lib/staff-lifecycle'

export function MissingPrimaryBanner({ staff, repair, schoolName }: {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'role'>
  repair: PrimaryRepair
  schoolName?: string
}) {
  const { t } = useTranslation('people')
  const create = useCreateAssignment()
  const update = useUpdateAssignment()
  const [failed, setFailed] = useState<string | null>(null)
  const [fixed, setFixed] = useState(false)
  const busy = create.isPending || update.isPending
  const job = t(jobKey(staff.role), { defaultValue: staff.role })
  const school = schoolName ?? t('profile.primaryFix.theirSchool')

  const fix = async () => {
    setFailed(null)
    try {
      if (repair.kind === 'promote') await update.mutateAsync({ staffId: staff.staffId, assignmentId: repair.assignmentId, data: { isPrimary: true } })
      else await create.mutateAsync({ staffId: staff.staffId, data: repair.data })
      setFixed(true)
      toast.success(t('profile.primaryFix.done', { name: staff.firstName, school }))
    } catch (err) {
      setFailed(staffRefusal(err, t, staff.firstName)?.text ?? t('profile.primaryFix.failed'))
    }
  }

  if (fixed) return null
  return (
    <InlineAlert variant="warning" title={t('profile.primaryFix.title', { name: staff.firstName })}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 flex-1">{t('profile.primaryFix.body', { job, school })}</span>
        <button
          type="button"
          className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[rgb(var(--action-primary-bg))] px-3.5 text-sm font-semibold text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1 disabled:opacity-50"
          onClick={() => void fix()}
          disabled={busy}
        >
          {t('profile.primaryFix.fix')}
        </button>
      </span>
      {failed && <span className="mt-1.5 block font-semibold" role="alert">{failed}</span>}
    </InlineAlert>
  )
}
