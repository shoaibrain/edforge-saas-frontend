import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { isRefusal } from '@edforge/api-client'
import { serverErrorMessage } from '@/lib/settings/server-errors'

/**
 * Toasts a failed write on a school page: the role message on a refusal (as
 * `useWriteErrorToast` does), our own copy for anything else — server text is
 * never shown.
 */
export function useSchoolWriteError(): (err: unknown) => void {
  const { t } = useTranslation('settings')
  return useCallback((err: unknown) => {
    toast.error(isRefusal(err) ? t('common.refused') : serverErrorMessage(err, t))
  }, [t])
}
