/**
 * Loading Screen
 *
 * Full-screen loader for lazy-loaded modules and session start, drawn with
 * the Pencil loading mark.
 */

import { useTranslation } from '@edforge/i18n'
import { PencilLoader } from '../loading-marks/PencilLoader'

interface LoadingScreenProps {
  message?: string
}

export function LoadingScreen({ message }: LoadingScreenProps) {
  const { t } = useTranslation('errors')
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <PencilLoader caption={message || t('loadingModule')} />
    </div>
  )
}
