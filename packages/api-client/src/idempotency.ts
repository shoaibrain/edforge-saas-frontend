export const IDEMPOTENCY_HEADER = 'Idempotency-Key'

/**
 * Whether a failed create may still have run on the server, so its retry must
 * reuse the key: no answer at all, or the gateway gave up (502/504) while the
 * handler can still commit. Any other answer settles the request.
 */
export function keepsIdempotencyKey(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null | undefined)?.response?.status
  return status === undefined || status === 502 || status === 504
}

/**
 * One Idempotency-Key per request body. A retry of the same body reuses its
 * key, so the server replays the first answer instead of creating twice; a
 * changed body gets a new key. Settle a key once the request has an answer.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>()

  keyFor(body: unknown): string {
    const signature = JSON.stringify(body)
    let key = this.keys.get(signature)
    if (!key) {
      key = crypto.randomUUID()
      this.keys.set(signature, key)
    }
    return key
  }

  settle(body: unknown, error?: unknown): void {
    if (error !== undefined && keepsIdempotencyKey(error)) return
    this.keys.delete(JSON.stringify(body))
  }
}
