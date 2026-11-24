/**
 * A refused staff write, shown in place inside its dialog. A record that
 * changed underneath (or a login that already exists, or an archive already
 * done) is not an error: the record reloads, the user is told, and the
 * dialog closes because its choices are stale.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { InlineAlert, onVersionConflict } from '@edforge/ui'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { staffKeys } from '../../hooks'
import { staffRefusal, type StaffRefusal } from '../../lib/staff-lifecycle'

export function useStaffRefusal({ staff, onReloaded }: { staff: Pick<StaffResponseDto, 'staffId' | 'firstName'>; onReloaded: () => void }) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const [shown, setShown] = useState<Pick<StaffRefusal, 'text' | 'tone'> | null>(null)

  const fail = (err: unknown) => {
    const known = staffRefusal(err, t, staff.firstName)
    if (known?.tone === 'info') {
      void onVersionConflict(queryClient, [staffKeys.detail(staff.staffId), staffKeys.history(staff.staffId), staffKeys.lists()], known.text)
      onReloaded()
      return
    }
    setShown(known ?? { text: readApiError(err).message, tone: 'danger' })
  }

  const alert = shown && <InlineAlert variant={shown.tone}>{shown.text}</InlineAlert>
  return { fail, alert, clear: () => setShown(null) }
}
