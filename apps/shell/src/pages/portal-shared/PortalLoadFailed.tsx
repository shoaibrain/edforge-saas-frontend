import { useTranslation } from '@edforge/i18n'
import { ErrorState } from '@edforge/ui'

/** A read that failed, or had no connection: never the page's "none yet". */
export function PortalLoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('portal')
  return <ErrorState title={t('empty.errorRetry')} retryLabel={t('empty.retry')} onRetry={onRetry} />
}
