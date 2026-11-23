import { toast } from 'sonner'

/** Codes the server sends when the record changed since it was read (Platform Core 13.B02). */
export const VERSION_CONFLICT_CODES = ['VERSION_CONFLICT', 'STUDENT_CHANGED', 'ENROLLMENT_CHANGED'] as const

export function isVersionConflict(err: unknown): boolean {
  const code = (err as { response?: { data?: { code?: unknown } } } | null)?.response?.data?.code
  return typeof code === 'string' && (VERSION_CONFLICT_CODES as readonly string[]).includes(code)
}

interface InvalidatingClient {
  invalidateQueries: (filters: { queryKey: readonly unknown[] }) => Promise<unknown>
}

/**
 * Refetches the changed record and tells the user. Nothing is resubmitted: they check the
 * fresh values and save again.
 */
export async function onVersionConflict(queryClient: InvalidatingClient, keys: ReadonlyArray<readonly unknown[]>, message: string): Promise<void> {
  toast.info(message, { id: 'version-conflict' })
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}
