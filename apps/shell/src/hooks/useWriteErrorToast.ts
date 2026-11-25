import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { isRefusal, readApiError, type ExtraConfig } from '@edforge/api-client'

/** Toasts a failed settings write: a role message on a refusal, the server's message otherwise. */
export function useWriteErrorToast(): (err: unknown) => void {
  const { t } = useTranslation('settings')
  return useCallback(
    (err: unknown) => {
      toast.error(isRefusal(err) ? t('common.refused') : readApiError(err).message)
    },
    [t],
  )
}

/** For writes whose refusal `useWriteErrorToast` explains, so the shell's generic 403 toast stays quiet. */
export const REFUSAL_SHOWN: ExtraConfig = { meta: { gracefulDegradation: true } }
