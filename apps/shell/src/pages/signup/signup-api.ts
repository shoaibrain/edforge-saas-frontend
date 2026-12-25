/**
 * The public sign-up API: its own address, no session and no tenant, so it
 * does not go through the signed-in client (edforge lambda/signup).
 */
const BASE: string = import.meta.env.VITE_SIGNUP_API_URL || '/api/public'

/** The terms version a sign-up accepts (server ACCEPTED_TERMS_VERSIONS). */
const TERMS_VERSION = '2026-12-v1'

export type SignupStatus = 'pending_verify' | 'pending_approval' | 'approved' | 'provisioned' | 'failed' | 'rejected'

export class SignupFailure extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message)
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new SignupFailure('OFFLINE', '')
  }
  const answer = (await res.json().catch(() => ({}))) as { error?: string; message?: string; retryAfterSeconds?: number }
  if (!res.ok) throw new SignupFailure(answer.error ?? 'INTERNAL', answer.message ?? '', answer.retryAfterSeconds)
  return answer as T
}

export const sendSignup = (schoolName: string, email: string, captchaToken: string) =>
  post<{ accepted: true }>('/signup', { schoolName, email, captchaToken, acceptTerms: true, termsVersion: TERMS_VERSION })

export const resendLink = (email: string, captchaToken: string) => post<{ accepted: true }>('/signup/resend', { email, captchaToken })

export const verifyLink = (signupId: string, token: string) => post<{ status: SignupStatus }>('/signup/verify', { signupId, token })

/** What the person typed, kept for this tab so the next page can name the school. */
export interface Asked {
  schoolName: string
  email: string
}

const KEY = 'edforge-signup'

export function keepAsked(asked: Asked): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(asked))
  } catch {
    // Storage is off: the next page words itself without the name.
  }
}

export function readAsked(): Asked | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Asked> | null
    return v && typeof v.schoolName === 'string' && typeof v.email === 'string' ? { schoolName: v.schoolName, email: v.email } : null
  } catch {
    return null
  }
}
