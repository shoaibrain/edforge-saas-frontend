/**
 * The staff list and the staff attendance pages draw no fresh line while
 * online and nothing waits; offline, or with saves waiting to send, the one
 * FR-1 line says how old the page is, in the words of the kit's
 * `offlineBanner` ("No internet · as of …").
 */
import { FreshLine, cn, useOnlineStatus, type FreshTime } from '@edforge/ui'
import { WifiOff } from 'lucide-react'
import { useWaitingSaveCounts } from '@edforge/config/waiting-saves'

/** `note`: what the page keeps while offline, where it does keep it ("changes save on this phone"). */
export function OfflineFresh({ asOf, note, className }: { asOf: FreshTime; note?: string; className?: string }) {
  const online = useOnlineStatus()
  const { waiting } = useWaitingSaveCounts()
  if (online && waiting === 0) return null
  const line = <FreshLine asOf={asOf} offline={!online} banner note={online ? undefined : note} glyph={online ? undefined : <WifiOff aria-hidden="true" className="h-4.5 w-4.5 flex-none" />} className={cn(!online && 'offline-line flex items-center gap-1.5', className)} />
  // The frame's offline line is announced (role=status); "waiting to send" online is not.
  return online || !asOf ? line : <div role="status">{line}</div>
}
