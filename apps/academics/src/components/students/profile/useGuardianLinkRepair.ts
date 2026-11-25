import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { onVersionConflict } from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { studentKeys, useRepairGuardianLink } from '../../../hooks/useStudents'
import { studentRefusal } from '../../../lib/student-refusals'
import { useAcademicsI18n } from '../../../lib/i18n'
import { linkFailureKey } from '../../../lib/school/students'

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]

const SAID = new Set<string>(['linked', 'invited', 'missing'])

/**
 * Link or repair one guardian's portal account and say what happened: linked
 * to an existing account, invited, being set up (`missing` while the account
 * is made), or failed with the reason. The student reloads either way; a
 * guardian removed meanwhile reloads it with a notice.
 */
export function useGuardianLinkRepair(studentId: string, schoolId: string | null | undefined) {
  const { t } = useAcademicsI18n()
  const queryClient = useQueryClient()
  const repair = useRepairGuardianLink()

  const run = (guardian: Guardian) => {
    if (!guardian.guardianId || !schoolId) return
    const name = `${guardian.firstName} ${guardian.lastName}`
    repair.mutate(
      { studentId, guardianId: guardian.guardianId, schoolId },
      {
        onSuccess: ({ linkStatus, linkFailureCode }) => {
          if (linkStatus === 'failed') toast.error(t('guardian.repair.failed', { name }), { description: t(`guardian.linkFailure.${linkFailureKey(linkFailureCode)}`, { code: linkFailureCode ?? '' }) })
          else toast.success(t(SAID.has(linkStatus) ? `guardian.repair.${linkStatus}` : 'guardian.repair.requested', { name, email: guardian.email ?? '' }))
        },
        onError: (err) => {
          const refused = studentRefusal(err, t)
          if (refused.reload) void onVersionConflict(queryClient, [studentKeys.profile(studentId), studentKeys.detail(studentId)], refused.text)
          else toast.error(refused.text)
        },
      },
    )
  }

  return { repair: run, repairingId: repair.isPending ? repair.variables?.guardianId ?? null : null }
}
