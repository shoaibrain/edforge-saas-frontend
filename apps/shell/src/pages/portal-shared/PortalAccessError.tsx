/**
 * The page a portal shows when it could not find who the user is acting for: the server's
 * refusal of the role in plain words, or a retry for a read that failed.
 */

import { Button, ErrorState } from '@edforge/ui'
import { readApiError } from '@edforge/api-client'
import { useTranslation } from '@edforge/i18n'

export interface PortalAccessErrorProps {
  error: unknown
  portal: 'parent' | 'student'
  onRetry: () => void
}

function goHome() {
  window.location.href = '/home'
}

export function PortalAccessError({ error, portal, onRetry }: PortalAccessErrorProps) {
  const { t } = useTranslation('portal')
  const retry = <Button onClick={onRetry}>{t('access.retry')}</Button>
  const home = <Button onClick={goHome}>{t('access.home')}</Button>

  const state = (() => {
    switch (readApiError(error).code) {
      case 'SCOPE_UNAVAILABLE':
        return { title: t('access.scopeUnavailable'), description: t('access.scopeUnavailableHint'), action: retry }
      case 'ROLE_CONTEXT_NOT_HELD':
        return {
          title: portal === 'parent' ? t('access.parentNotHeld') : t('access.studentNotHeld'),
          description: t('access.notHeldHint'),
          action: home,
        }
      case 'INVALID_ROLE_CONTEXT':
        return { title: t('access.invalidRole'), description: t('access.invalidRoleHint'), action: home }
      default:
        return {
          title: portal === 'parent' ? t('access.childrenFailed') : t('access.studentFailed'),
          description: t('access.failedHint'),
          action: retry,
        }
    }
  })()

  return (
    <div className="min-h-96 flex items-center justify-center p-6">
      <ErrorState size="page" {...state} />
    </div>
  )
}
