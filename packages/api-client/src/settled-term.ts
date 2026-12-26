/**
 * The one search behaviour for every read that asks the server (pilot report,
 * Dec 2026: lists reloading on every letter). A read takes the words through
 * `useSettledTerm`, so any box, dock or picker may hand it each keystroke.
 */
import { useEffect, useRef, useState } from 'react'

export const SEARCH_PAUSE_MS = 300
const SHORTEST = 2

/**
 * The words the server should be asked for now ('' for none; one letter is
 * never sent). Words that arrive after a quiet spell (a paste, Enter, a box
 * that already waited) go at once; a burst of typing goes when it pauses.
 * `pending` is true while the box is ahead of the answer's words: don't call
 * the list empty then.
 */
export function useSettledTerm(raw: string | undefined): { term: string; pending: boolean } {
  const typed = raw?.trim() ?? ''
  const wanted = typed.length < SHORTEST ? '' : typed
  const [term, setTerm] = useState(wanted)
  const last = useRef({ typed, at: Number.NEGATIVE_INFINITY })

  useEffect(() => {
    if (typed !== last.current.typed) {
      const now = Date.now()
      const quiet = now - last.current.at >= SEARCH_PAUSE_MS
      last.current = { typed, at: now }
      if (!typed || (quiet && wanted)) {
        setTerm(wanted)
        return
      }
    }
    const timer = setTimeout(() => setTerm(wanted), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [typed, wanted])

  return { term, pending: term !== wanted }
}

/** A filtered read's query with its `search` settled. `hold`: the first words aren't ready, so ask nothing. */
export function useSettledQuery<Query extends { search?: string }>(query: Query): { query: Query; hold: boolean } {
  const { term, pending } = useSettledTerm(query.search)
  return { query: { ...query, search: term || undefined }, hold: pending && !term }
}
