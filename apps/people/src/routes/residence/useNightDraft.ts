/**
 * Tonight's marks not yet on the server, kept on this device so a lost
 * connection or a reload loses none of them. Only student ids and marks are
 * kept, and a night's marks go only once its save lands or the person who took
 * them lets them go.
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

/** The oldest night before `today` whose count for this residence never reached the server. */
export function unsentNight(residence: string, today: string): string | undefined {
  try {
    const prefix = `${PREFIX}${residence}:`
    return Object.keys(window.localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .filter((night) => night < today && Object.keys(read(`${residence}:${night}`).marks).length > 0)
      .sort()[0]
  } catch {
    return undefined
  }
}

export function discardNight(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key)
  } catch {
    /* nothing was kept */
  }
}

export function useNightDraft(key: string) {
  const [draft, setDraft] = useState<Draft>(() => read(key))

  useEffect(() => {
    try {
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
