/**
 * The user's profile, and so their school roles, did not load: what they may
 * see is unknown, not refused. Says so, with Try again.
 */

import { RefreshCw } from 'lucide-react'
import { Button, ErrorState } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export function ProfileLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('errors')
  return (
    <div className="px-4 py-6 sm:px-6">
      <ErrorState
        size="page"
        title={t('profileLoad.title')}
        description={t('profileLoad.description')}
        action={
          <Button variant="secondary" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t('profileLoad.retry')}
          </Button>
        }
      />
    </div>
  )
}
