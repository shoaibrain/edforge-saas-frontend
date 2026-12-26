/**
 * Gets past the hosting's browser check (see `@edforge/api-client/hosting-guard`). Only a full page load can
 * pass it. The page reloads itself only when that cannot lose anything: a read was refused, no save is on its
 * way, and the person has not pressed or typed anything on this page. Otherwise it asks.
 */
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { HOSTING_CHALLENGE_EVENT, writesInFlight, type HostingChallengeDetail } from '@edforge/api-client/hosting-guard'

const CHECK_TOAST_ID = 'edforge-hosting-check'
const AUTO_RELOAD_KEY = 'edforge:hosting-check-reload'
/** A check that a reload did not clear is not reloaded for again this soon. */
const AUTO_RELOAD_GAP_MS = 10 * 60 * 1000

/** True when the reload was recorded and none was made lately; without storage a loop cannot be ruled out. */
function claimAutoReload(now: number): boolean {
  try {
    const last = Number(sessionStorage.getItem(AUTO_RELOAD_KEY) ?? 0)
    if (now - last < AUTO_RELOAD_GAP_MS) return false
    sessionStorage.setItem(AUTO_RELOAD_KEY, String(now))
    return true
  } catch {
    return false
  }
}

export function installHostingChallengeRecovery({
  reload = () => window.location.reload(),
  openCheck = () => void window.open('/', '_blank', 'noopener'),
}: { reload?: () => void; openCheck?: () => void } = {}): () => void {
  let touchedPath: string | null = null
  const touched = (event: Event) => {
    // Following a link leaves nothing behind to lose.
    if ((event.type === 'click' || event.type === 'keydown') && event.target instanceof Element && event.target.closest('a[href]')) return
    touchedPath = window.location.pathname
  }
  const events = ['click', 'keydown', 'input', 'change'] as const
  events.forEach((name) => document.addEventListener(name, touched, true))

  const recover = (event: Event) => {
    const { write } = (event as CustomEvent<HostingChallengeDetail>).detail
    const nothingToLose = !write && touchedPath !== window.location.pathname && writesInFlight() === 0
    if (nothingToLose && navigator.onLine && document.visibilityState === 'visible' && claimAutoReload(Date.now())) {
      reload()
      return
    }
    // A new tab passes the check for every tab, so whatever is on this page stays.
    toast.error(String(i18n.t(`common:hostingCheck.${write ? 'saveMessage' : nothingToLose ? 'reloadMessage' : 'keepMessage'}`)), {
      id: CHECK_TOAST_ID,
      duration: Infinity,
      action: {
        label: String(i18n.t(nothingToLose ? 'common:update.reload' : 'common:hostingCheck.open')),
        onClick: nothingToLose ? reload : openCheck,
      },
    })
  }
  window.addEventListener(HOSTING_CHALLENGE_EVENT, recover)

  return () => {
    events.forEach((name) => document.removeEventListener(name, touched, true))
    window.removeEventListener(HOSTING_CHALLENGE_EVENT, recover)
  }
}
