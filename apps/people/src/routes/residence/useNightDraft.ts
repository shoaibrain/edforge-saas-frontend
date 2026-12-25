/**
 * Tonight's marks not yet on the server, kept on this device so a lost
 * connection or a reload loses none of them. Only student ids and marks are
 * kept, one night per residence, and they go once the save lands.
 */
import { useCallback, useEffect, useState } from 'react'
import type { NightMark } from '../../lib/care-transport/night-attendance'

const PREFIX = 'ef-night:'
interface Draft {
  marks: Record<string, NightMark>
  queued: boolean
}
const EMPTY: Draft = { marks: {}, queued: false }

function read(key: string): Draft {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as Draft) : EMPTY
  } catch {
    return EMPTY
  }
}

export function useNightDraft(key: string) {
  const [draft, setDraft] = useState<Draft>(() => read(key))

  useEffect(() => {
    try {
      // An earlier night's marks are of no use: the sheet they were for has passed.
      const night = key.slice(key.lastIndexOf(':') + 1)
      for (const k of Object.keys(window.localStorage)) {
        if (k.startsWith(PREFIX) && !k.endsWith(`:${night}`)) window.localStorage.removeItem(k)
      }
      if (draft === EMPTY) window.localStorage.removeItem(PREFIX + key)
      else window.localStorage.setItem(PREFIX + key, JSON.stringify(draft))
    } catch {
      /* private mode: the marks last as long as the page */
    }
  }, [key, draft])

  return {
    marks: draft.marks,
    queued: draft.queued,
    set: useCallback((id: string, mark: NightMark) => setDraft((d) => ({ queued: false, marks: { ...d.marks, [id]: mark } })), []),
    queue: useCallback(() => setDraft((d) => ({ ...d, queued: true })), []),
    clear: useCallback(() => setDraft(EMPTY), []),
  }
}
