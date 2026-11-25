/**
 * Archive a staff member: they leave the directory and nothing is deleted.
 * The server archives only an ended employment. For someone still employed
 * the dialog shows what ending it today does (a dry run) and offers to
 * terminate today and archive, or to end the employment first, with its own
 * status and date, in the employment status dialog.
 */

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, Modal, ModalFooter, PreviewApply } from '@edforge/ui'
import type { StaffResponseDto, UpdateEmploymentStatusDto } from '@aibrains/shared-types'
import { useArchiveStaff, useEmploymentStatusPlan, useSchools } from '../../hooks'
import { ENDED_EMPLOYMENT, planLines, takesAccess } from '../../lib/staff-lifecycle'
import { useStaffRefusal } from './useStaffRefusal'

export interface ArchiveStaffDialogProps {
  staff: StaffResponseDto
  onClose: () => void
  /** Called after the archive, so the page can close what showed the record. */
  onArchived?: () => void
  /** Opens the employment status dialog for this staff member. */
  onEndEmployment: (staff: StaffResponseDto) => void
}

export function ArchiveStaffDialog({ staff, onClose, onArchived, onEndEmployment }: ArchiveStaffDialogProps) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const archive = useArchiveStaff()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const [employed, setEmployed] = useState(!ENDED_EMPLOYMENT.has(staff.employmentStatus))
  const name = `${staff.firstName} ${staff.lastSurname}`

  // `?terminate=true` terminates on the server's (UTC) day, so the plan is asked for that day.
  const terminateToday = useMemo<UpdateEmploymentStatusDto | null>(
    () => (employed ? { employmentStatus: 'terminated', effectiveDate: new Date().toISOString().slice(0, 10) } : null),
    [employed],
  )
  const plan = useEmploymentStatusPlan(staff.staffId, terminateToday)

  const submit = (terminate: boolean) => {
    clear()
    archive.mutate(
      { staffId: staff.staffId, terminate },
      {
        onSuccess: () => {
          toast.success(t(terminate ? 'archive.doneTerminated' : 'archive.done', { name }))
          onArchived?.()
          onClose()
        },
        onError: (err) => {
          if (readApiError(err).code === 'STAFF_EMPLOYMENT_NOT_ENDED') setEmployed(true)
          fail(err)
        },
      },
    )
  }

  const close = () => {
    if (!archive.isPending) onClose()
  }

  return (
    <Modal open onClose={close} title={t('archive.title', { name })} description={t('archive.body')} size="lg">
      {employed ? (
        <PreviewApply
          title={t('archive.plan.title', { name: staff.firstName })}
          summary={t('archive.plan.summary')}
          state={plan.isPending ? 'loading' : plan.data ? 'ready' : 'failed'}
          loadingLabel={t('lifecycle.plan.loading')}
          failed={{ message: t('lifecycle.plan.failed'), retryLabel: t('lifecycle.plan.retry'), onRetry: () => void plan.refetch() }}
          lines={plan.data ? planLines(plan.data, { t, schoolName: (id) => schoolMap.get(id), formatDate: (day) => format(day, 'medium', { secondary: true }) }) : []}
          empty={t('lifecycle.plan.empty')}
          refusal={alert}
          confirm={plan.data && takesAccess(plan.data) ? { label: t('archive.confirm', { name: staff.firstName }) } : undefined}
          back={{ label: t('actions.cancel'), onClick: close }}
          secondary={{ label: t('archive.endFirst'), onClick: () => onEndEmployment(staff) }}
          primary={{ label: t('archive.terminateAndArchive'), onClick: () => submit(true), danger: true, busy: archive.isPending }}
        />
      ) : (
        <>
          {alert}
          <ModalFooter>
            <Button variant="outline" onClick={close} disabled={archive.isPending}>{t('actions.cancel')}</Button>
            <Button variant="danger" onClick={() => submit(false)} isLoading={archive.isPending}>{t('archive.submit')}</Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
