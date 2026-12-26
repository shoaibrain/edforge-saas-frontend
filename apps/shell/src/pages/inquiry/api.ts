/**
 * The school's public inquiry link (edforge #1938). The token in the path is the
 * only credential, so these calls go out with plain fetch: no sign-in token, no
 * tenant header, and a 401 never sends a family to a login page.
 */
import type { PublicInquiryFormDto, PublicInquirySubmitDto } from '@aibrains/shared-types'

const address = (token: string) => `/api/public-inquiries/${encodeURIComponent(token)}`

export type Opened = { kind: 'open'; form: PublicInquiryFormDto } | { kind: 'gone' }

/** `gone` only on a 404; any other failure throws, so a bad connection never reads as a dead link. */
export async function openForm(token: string): Promise<Opened> {
  const res = await fetch(address(token), { credentials: 'omit', cache: 'no-store' })
  if (res.status === 404) return { kind: 'gone' }
  if (!res.ok) throw new Error(`inquiry form ${res.status}`)
  const body = (await res.json()) as PublicInquiryFormDto & { data?: PublicInquiryFormDto }
  return { kind: 'open', form: body.data ?? body }
}

export type Outcome =
  | { kind: 'sent' }
  | { kind: 'gone' }
  | { kind: 'invalid'; fields: string[] }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'failed' }

export async function send(token: string, body: PublicInquirySubmitDto): Promise<Outcome> {
  try {
    const res = await fetch(address(token), {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return { kind: 'sent' }
    if (res.status === 404) return { kind: 'gone' }
    if (res.status === 429) return { kind: 'limited', retryAfter: Number(res.headers.get('Retry-After')) || 3600 }
    if (res.status === 400) {
      const problem = (await res.json().catch(() => null)) as { meta?: { fields?: string[] } } | null
      return { kind: 'invalid', fields: problem?.meta?.fields ?? [] }
    }
    return { kind: 'failed' }
  } catch {
    return { kind: 'failed' }
  }
}
