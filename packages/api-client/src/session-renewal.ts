/**
 * A 401 is not yet the end of a session. The token can lapse on a slow network,
 * and a request goes without one when the renewal before it could not reach
 * sign-in. Renew once and send it again: only a server that still refuses, or
 * sign-in saying the session is over, signs anyone out.
 */
import { checkSession, getIdToken, isSessionRevokedError, isSigningOut } from '@edforge/auth'
import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { asUnreachableSignIn } from './errors'
import { isApiRequest } from './request-guard'

type Renewed = InternalAxiosRequestConfig & { sessionRenewed?: boolean }

const installed = new WeakSet<AxiosInstance>()

let renewing: ReturnType<typeof checkSession> | undefined

/** Requests refused together share one renewal. */
function renew(): ReturnType<typeof checkSession> {
  renewing ??= checkSession({ renew: true }).finally(() => {
    renewing = undefined
  })
  return renewing
}

function subject(token: unknown): string | undefined {
  try {
    return JSON.parse(atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub
  } catch {
    return undefined
  }
}

/** Install before the client's 401 handlers. */
export function installSessionRenewal(instance: AxiosInstance): void {
  if (installed.has(instance)) return
  installed.add(instance)
  instance.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as Renewed | undefined
    if (error.response?.status !== 401 || !config || config.sessionRenewed || !isApiRequest(config, instance)) throw error
    if (isSigningOut() || isSessionRevokedError(error)) throw error
    // Refused after another request had already renewed: the newer token only needs sending.
    const held = await getIdToken()
    const session = held && config.headers.get('Authorization') !== `Bearer ${held}` ? 'valid' : await renew()
    if (session === 'signed-out') throw error
    if (session === 'unreachable') throw asUnreachableSignIn(error)
    // Someone else has signed in on this device since: never send one person's request as another.
    const sender = subject(config.headers.get('Authorization'))
    const current = subject(await getIdToken())
    if (sender && current && sender !== current) throw error
    // Sending a save again is safe: a 401 is answered before anything is done.
    config.sessionRenewed = true
    return instance.request(config)
  })
}
