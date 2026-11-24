import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { isRefusal, readApiError } from '@edforge/api-client'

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
