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
import { ENDED_EMPLOYMENT, isClassesUnknownError, openClassesFromRefusal, planLines, statusLabel, takesAccess } from '../../lib/staff-lifecycle'
import { Archive } from 'lucide-react'
import { cn } from '@edforge/ui'
import { jobKey } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { WhatHappens } from '../people-ui/kit'
import { SOFT } from '../people-ui/tones'

const BTN = 'inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
import { useStaffRefusal } from './useStaffRefusal'
import { OpenClassesCallout, type OpenClassesPrompt } from './OpenClassesCallout'

export interface ArchiveStaffDialogProps {
  staff: StaffResponseDto
  /** When they last signed in, if the caller knows. */
  lastLoginAt?: string
  onClose: () => void
  /** Called after the archive, so the page can close what showed the record. */
  onArchived?: () => void
  /** Opens the employment status dialog for this staff member. */
  onEndEmployment: (staff: StaffResponseDto) => void
}

export function ArchiveStaffDialog({ staff, lastLoginAt, onClose, onArchived, onEndEmployment }: ArchiveStaffDialogProps) {
  const { t, i18n } = useTranslation('people')
  const { format, today } = useSchoolDate()
  const { schoolMap } = useSchools()
  const archive = useArchiveStaff()
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })
  const [employed, setEmployed] = useState(!ENDED_EMPLOYMENT.has(staff.employmentStatus))
  const [openClassesPrompt, setOpenClassesPrompt] = useState<OpenClassesPrompt | null>(null)
  const name = `${staff.firstName} ${staff.lastSurname}`

  // `?terminate=true` terminates on the server's (UTC) day, so the plan is asked for that day.
  const terminateToday = useMemo<UpdateEmploymentStatusDto | null>(
    () => (employed ? { employmentStatus: 'terminated', effectiveDate: new Date().toISOString().slice(0, 10) } : null),
    [employed],
  )
  const plan = useEmploymentStatusPlan(staff.staffId, terminateToday)

  const submit = (terminate: boolean, confirmOpenClasses?: boolean) => {
    clear()
    setOpenClassesPrompt(null)
    archive.mutate(
      { staffId: staff.staffId, terminate, ...(confirmOpenClasses ? { confirmOpenClasses: true } : {}) },
      {
        onSuccess: () => {
          toast.success(t(terminate ? 'archive.doneTerminated' : 'archive.done', { name }))
          onArchived?.()
          onClose()
        },
        onError: (err) => {
          const sections = openClassesFromRefusal(err)
          if (sections) {
            setOpenClassesPrompt({ kind: 'confirm', sections })
            return
          }
          if (isClassesUnknownError(err)) {
            setOpenClassesPrompt({ kind: 'unknown' })
            return
          }
          if (readApiError(err).code === 'STAFF_EMPLOYMENT_NOT_ENDED') setEmployed(true)
          fail(err)
        },
      },
    )
  }

  const close = () => {
    if (!archive.isPending) onClose()
  }

  const openClassesCallout = (
    <OpenClassesCallout
      prompt={openClassesPrompt}
      name={staff.firstName}
      schoolMap={schoolMap}
      busy={archive.isPending}
      onConfirm={() => submit(true, true)}
      onRetry={() => submit(true, false)}
      onCancel={close}
    />
  )

  if (!employed) {
    const lastSeen = lastLoginAt ? daysAgo(t, lastLoginAt, today, i18n.language) : undefined
    return (
      <Modal
        open
        presentation="auto"
        size="xl"
        sheetHeight="auto"
        onClose={close}
        title={t('archive.titleQ', { name })}
        description={[staff.role ? t(jobKey(staff.role), { defaultValue: staff.role }) : '', staff.terminationDate ? t('statusChange.sinceLeft', { status: statusLabel(t, staff.employmentStatus).toLowerCase(), date: format(staff.terminationDate, 'medium') }) : statusLabel(t, staff.employmentStatus)].filter(Boolean).join(' · ')}
        icon={<span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-xl', SOFT.neutral)} aria-hidden="true"><Archive className="h-6 w-6" /></span>}
        footer={<>
            <button type="button" className={cn(BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')} onClick={close} disabled={archive.isPending}>{t('actions.cancel')}</button>
            <button type="button" className={cn(BTN, 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95')} onClick={() => submit(false)} disabled={archive.isPending}>{t('archive.submit')}</button>
          </>}
      >
        <div className="flex flex-col gap-3.5">
        {alert}
        {openClassesCallout}
        <WhatHappens
          title={t('archive.whatNow')}
          lines={[
            ...(staff.accessStatus === 'active' ? [{ id: 'login', kind: 'take' as const, text: lastSeen ? t('archive.loginOffSeen', { when: lastSeen }) : t('archive.loginOff') }] : []),
            { id: 'lists', kind: 'take' as const, text: t('archive.leavesLists') },
            { id: 'stays', kind: 'keep' as const, text: t('archive.stays') },
          ]}
        />
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={close} title={t('archive.title', { name })} description={t('archive.body')} size="lg" presentation="auto">
      {employed ? (
        <PreviewApply
          title={t('archive.plan.title', { name: staff.firstName })}
          summary={t('archive.plan.summary')}
          state={plan.isPending ? 'loading' : plan.data ? 'ready' : 'failed'}
          loadingLabel={t('lifecycle.plan.loading')}
          failed={{ message: t('lifecycle.plan.failed'), retryLabel: t('lifecycle.plan.retry'), onRetry: () => void plan.refetch() }}
          lines={plan.data ? planLines(plan.data, { t, schoolName: (id) => schoolMap.get(id), formatDate: (day) => format(day, 'medium', { secondary: true }) }) : []}
          empty={t('lifecycle.plan.empty')}
          refusal={openClassesPrompt ? openClassesCallout : alert}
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
