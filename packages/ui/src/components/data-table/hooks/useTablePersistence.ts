
const STORAGE_PREFIX = 'dt:'
const SCHEMA_VERSION = 1

export interface PersistedTableState {
  v?: number
  /** The table's search text. */
  globalFilter?: string
  [key: string]: unknown
}

function readKey(tableId: string): PersistedTableState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + tableId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedTableState
    if (parsed.v !== SCHEMA_VERSION) return null
    return parsed
  } catch {
    return null
  }
}

function writeKey(tableId: string, value: PersistedTableState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      STORAGE_PREFIX + tableId,
      JSON.stringify({ v: SCHEMA_VERSION, ...value })
    )
  } catch {
    // localStorage can throw under quota / private mode — silently degrade.
  }
}

/**
 * Read-once snapshot of a table's persisted state. Returns `null` when the
 * tableId is unset or storage is empty / corrupt. Safe to call during render.
 */
export function readPersistedTableState(
  tableId: string | undefined
): PersistedTableState | null {
  if (!tableId) return null
  return readKey(tableId)
}

/** Immediate write of a table's persisted state. No-op when `tableId` is empty. */
export function writePersistedTableState(tableId: string, value: PersistedTableState): void {
  if (!tableId) return
  writeKey(tableId, value)
}
