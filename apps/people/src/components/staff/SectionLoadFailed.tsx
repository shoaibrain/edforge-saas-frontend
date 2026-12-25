import { useTranslation } from '@edforge/i18n'
import { ErrorState } from '@edforge/ui'

/** A section whose read failed: never its "none yet". */
export function SectionLoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('people')
  return <ErrorState title={t('profile.tabError.title')} retryLabel={t('profile.tabError.retry')} onRetry={onRetry} />
}
