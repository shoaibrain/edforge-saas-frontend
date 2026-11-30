/**
 * OfflineBanner (#717 spec §10.4): says what is true — the work is kept on this
 * phone — and nothing more. Renders only while the browser is offline.
 */
import { WifiOff } from 'lucide-react'
import { cn } from '../../utils'
import { useOnlineStatus } from '../../hooks/useDeviceSignals'
import { useHigLabels } from './labels'

export interface OfflineBannerProps {
  /** Override the message, e.g. for a screen that saves nothing locally. */
  message?: string
  className?: string
}

export function OfflineBanner({ message, className }: OfflineBannerProps) {
  const online = useOnlineStatus()
  const labels = useHigLabels()
  if (online) return null
  return (
    <div
      role="status"
      className={cn(
        'flex min-h-9 items-center gap-2 bg-[rgb(var(--state-warning-bg))] px-4 py-2 text-sm font-semibold leading-snug text-[rgb(var(--state-warning-fg))]',
        className,
      )}
    >
      <WifiOff aria-hidden="true" className="h-4 w-4 flex-none" />
      {message ?? labels.offline}
    </div>
  )
}
