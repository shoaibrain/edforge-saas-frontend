/**
 * This browser's side of web push. A subscription belongs to the browser, not
 * to the person signed in, so the person who made it is written beside it and
 * signing out removes it.
 */
const OWNER = 'edforge.push.owner'

export const pushSupported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window

export async function pushManager(): Promise<PushManager | null> {
  if (!pushSupported()) return null
  return (await navigator.serviceWorker.getRegistration())?.pushManager ?? null
}

export const pushOwner = {
  read: () => localStorage.getItem(OWNER),
  write: (owner: string) => localStorage.setItem(OWNER, owner),
  clear: () => localStorage.removeItem(OWNER),
}

/** Never throws: sign-out goes on whatever the browser does. The server drops a dead subscription when it next sends to it. */
export async function dropPushSubscription(): Promise<void> {
  try {
    pushOwner.clear()
    await (await (await pushManager())?.getSubscription())?.unsubscribe()
  } catch {
    // nothing to remove
  }
}

const b64 = (buffer: ArrayBuffer | null) => (buffer ? btoa(String.fromCharCode(...new Uint8Array(buffer))) : '')

export const deviceOf = (sub: PushSubscription) => ({ endpoint: sub.endpoint, keys: { p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) } })
