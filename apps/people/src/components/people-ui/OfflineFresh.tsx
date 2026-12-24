/**
 * The staff list, the leave board and the staff attendance day draw no fresh
 * line while online and nothing waits; offline, or with saves waiting to
 * send, the one FR-1 line says how old the page is (kit `offlineBanner`).
 */
import { FreshLine, useOnlineStatus, type FreshTime } from '@edforge/ui'
import { useWaitingSaveCounts } from '@edforge/config/waiting-saves'

/** `note`: what the page keeps while offline, where it does keep it ("changes save on this phone"). */
export function OfflineFresh({ asOf, note, className }: { asOf: FreshTime; note?: string; className?: string }) {
  const online = useOnlineStatus()
  const { waiting } = useWaitingSaveCounts()
  if (online && waiting === 0) return null
  return <FreshLine asOf={asOf} offline={!online} note={online ? undefined : note} className={className} />
}
