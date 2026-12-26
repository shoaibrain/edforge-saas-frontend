/**
 * A save from an editor that may have been open a long time. It reads the record
 * again first, and writes only when nobody else changed what this save would
 * write; otherwise the caller shows both values and the person chooses.
 */
import { isVersionConflict } from '@edforge/ui'

const ATTEMPTS = 3

export type SaveOutcome<R, K extends string> = { saved: true } | { saved: false; latest: R; changed: K[] }

const canonical = (value: unknown): string =>
  JSON.stringify(value ?? null, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )

export const sameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b)

export async function saveOverLatest<R, K extends string>(save: {
  /** What the editor showed for each value it is about to write. */
  base: Partial<Record<K, unknown>>
  /** The values it is about to write. */
  mine: Partial<Record<K, unknown>>
  read: () => Promise<R>
  pick: (record: R) => Partial<Record<K, unknown>>
  /** `version` is the one just read; the server refuses the write if it moved on. */
  write: (version: number | undefined) => Promise<unknown>
}): Promise<SaveOutcome<R, K>> {
  for (let attempt = 1; ; attempt++) {
    const latest = await save.read()
    const theirs = save.pick(latest)
    const changed = (Object.keys(save.mine) as K[]).filter(
      (key) => !sameValue(theirs[key], save.base[key]) && !sameValue(theirs[key], save.mine[key]),
    )
    if (changed.length > 0) return { saved: false, latest, changed }
    try {
      await save.write((latest as { version?: number }).version)
      return { saved: true }
    } catch (err) {
      if (attempt >= ATTEMPTS || !isVersionConflict(err)) throw err
    }
  }
}
