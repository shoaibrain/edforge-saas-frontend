/**
 * Loading Screen
 *
 * The quiet loader for module and page loads inside the app (Academics,
 * People, Finance, lazy pages): a thin line at the top of the content, shown
 * only when the load takes longer than 300 ms. The brand loader is
 * AppStartLoader and plays only while the signed-in app starts.
 */

import { useTranslation } from '@edforge/i18n'
import './loading-screen.css'

interface LoadingScreenProps {
  message?: string
}

export function LoadingScreen({ message }: LoadingScreenProps) {
  const { t } = useTranslation('errors')
  return (
    <div className="ef-quiet-load" role="status">
      <span className="ef-quiet-load__bar" aria-hidden="true" />
      <span className="sr-only">{message || t('loadingModule')}</span>
    </div>
  )
}
