/**
 * Shown on a closed classroom's page while acadSectionClosedLock is on: when
 * it closed and why, that it reads only, and Reopen after a confirm
 * (POST /sections/:id/reopen). Places ended by the close stay ended.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Archive } from 'lucide-react'
import { Button, InlineAlert } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'
import { useReopenSection } from '../../hooks/useSections'
import { classroomTitle } from '../../lib/add-students'
import { closeReasonKey, reopenRefusal } from '../../lib/classroom-lifecycle'
import type { SectionWave1 } from '../../types/wave1'
import { ConfirmationDialog } from '../common/ConfirmationDialog'

export function ClosedClassroomBanner({ section, schoolId, canReopen }: { section: SectionWave1; schoolId: string; canReopen: boolean }) {
  const { t } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const reopen = useReopenSection()
  const [confirming, setConfirming] = useState(false)
  const name = classroomTitle(section)

  const title = section.endDate
    ? t('classrooms.closed.title', { date: format(section.endDate, 'medium', { secondary: true }) })
    : t('classrooms.closed.titleNoDate')
  const reason = section.closeReason ? t(`classrooms.close.reasons.${closeReasonKey(section.closeReason)}`) : null

  const confirm = async () => {
    try {
      await reopen.mutateAsync({ sectionId: section.sectionId, schoolId })
      toast.success(t('classrooms.closed.reopened', { name }))
    } catch (err) {
      toast.error(reopenRefusal(err, t))
    }
    setConfirming(false)
  }

  return (
    <>
      <InlineAlert variant="info" icon={<Archive className="h-4 w-4" aria-hidden="true" />} title={title}>
        <span className="block">{reason ? `${reason} · ${t('classrooms.closed.body')}` : t('classrooms.closed.body')}</span>
        {canReopen && (
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setConfirming(true)}>
            {t('classrooms.closed.reopen')}
          </Button>
        )}
      </InlineAlert>
      <ConfirmationDialog
        open={confirming}
        onClose={() => !reopen.isPending && setConfirming(false)}
        onConfirm={confirm}
        title={t('classrooms.closed.reopenTitle', { name })}
        description={t('classrooms.closed.reopenBody')}
        confirmText={t('classrooms.closed.reopen')}
        cancelText={t('classrooms.closed.reopenKeep')}
        isLoading={reopen.isPending}
      />
    </>
  )
}
