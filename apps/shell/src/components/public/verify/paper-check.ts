export type PaperCheck =
  | {
      kind: 'valid' | 'revoked' | 'expired'
      schoolName: string
      documentType: string
      duplicateNumber?: number
      paperNumber?: string
      holderName?: string
    }
  | { kind: 'unverified' }
  | { kind: 'unavailable' }
  | { kind: 'offline' }

interface PaperCheckBody {
  status?: unknown
  schoolName?: unknown
  documentType?: unknown
  duplicateNumber?: unknown
  paperNumber?: unknown
  holderName?: unknown
}

/**
 * The one request the page makes. It is a bare fetch, not the API client, so
 * no token or tenant header goes with it, and the token appears nowhere but
 * this request's path.
 */
export async function checkPaper(token: string, signal?: AbortSignal): Promise<PaperCheck> {
  let response: Response
  try {
    response = await fetch(`/api/tenants/verify/${encodeURIComponent(token)}`, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    return { kind: 'offline' }
  }
  if (response.status === 404) return { kind: 'unverified' }
  if (!response.ok) return { kind: 'unavailable' }
  let body: PaperCheckBody
  try {
    const json = (await response.json()) as { data?: PaperCheckBody } & PaperCheckBody
    body = json.data ?? json
  } catch {
    return { kind: 'unavailable' }
  }
  if (
    (body.status !== 'valid' && body.status !== 'revoked' && body.status !== 'expired') ||
    typeof body.schoolName !== 'string' ||
    typeof body.documentType !== 'string'
  ) {
    return { kind: 'unavailable' }
  }
  return {
    kind: body.status,
    schoolName: body.schoolName,
    documentType: body.documentType,
    ...(typeof body.duplicateNumber === 'number' ? { duplicateNumber: body.duplicateNumber } : {}),
    ...(typeof body.paperNumber === 'string' && body.paperNumber ? { paperNumber: body.paperNumber } : {}),
    ...(typeof body.holderName === 'string' && body.holderName ? { holderName: body.holderName } : {}),
  }
}

/** `transfer_certificate` or `TransferCertificate` as "Transfer certificate". */
export function documentTypeLabel(type: string): string {
  const words = type
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
