/**
 * Fallback for a permission-gated route. When the user's profile (and so
 * their school roles) failed to load, the gate cannot know the answer:
 * show a retry instead of telling a permitted user they are denied.
 */

import { RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useShell } from '../../lib/shell-context'
import { AccessDenied } from './AccessDenied'

export function AccessFallback() {
  const { profileLoadFailed, retryProfileLoad } = useShell()
  const { t } = useTranslation('errors')

  if (!profileLoadFailed) return <AccessDenied />

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-warning-bg)/0.18)] flex items-center justify-center mx-auto mb-6">
          <WifiOff className="w-8 h-8 text-[rgb(var(--state-warning-fg))]" />
        </div>
        <h1 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">
          {t('profileLoad.title')}
        </h1>
        <p className="text-sm text-[rgb(var(--text-secondary))] mb-8">{t('profileLoad.description')}</p>
        <Button onClick={retryProfileLoad} className="inline-flex items-center gap-2">
          <RefreshCw className="w-4 h-4" />
          {t('profileLoad.retry')}
        </Button>
      </div>
    </div>
  )
}
