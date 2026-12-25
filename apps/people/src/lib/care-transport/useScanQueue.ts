/**
 * Taps are kept on this device first and sent in order, so a lost signal loses nothing (FR-2).
 * Each carries the time it was made and its own mutationId, so sending one twice changes nothing.
 * Every saved trip is sent, not just the one on screen: a trip that has ended still gets its taps.
 */
import { useCallback, useEffect, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { isTransientError, readApiError } from '@edforge/api-client/errors'
import { sendScans } from './helper-api'
import type { Scan } from './helper-model'

const PER_REQUEST = 50
const PREFIX = 'edforge.transport.taps.'
const CHANGED = 'edforge:transport-taps'
const REFUSED = 'edforge:transport-taps-refused'

interface Saved {
  schoolId: string
  routeId: string
  scans: Scan[]
}

function read(tripId: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + tripId) ?? 'null') as Saved | null
  } catch {
    return null
  }
}

function write(tripId: string, saved: Saved) {
  if (saved.scans.length) localStorage.setItem(PREFIX + tripId, JSON.stringify(saved))
  else localStorage.removeItem(PREFIX + tripId)
  window.dispatchEvent(new Event(CHANGED))
}

const savedTrips = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length))

const unsentCount = () => savedTrips().reduce((n, id) => n + (read(id)?.scans.length ?? 0), 0)

/** A signed-out or not-allowed answer keeps the taps: the right person may still send them. */
const keepFor = (error: unknown) => isTransientError(error) || [401, 403].includes(readApiError(error).status ?? 0)

let sending: Promise<void> | null = null
/** The last send could not get through: what is saved is waiting, not merely on its way. */
let stalled = false

async function sendTrip(tripId: string, client: QueryClient) {
  for (let saved = read(tripId); saved?.scans.length; saved = read(tripId)) {
    const batch = saved.scans.slice(0, PER_REQUEST)
    try {
      const { results } = await sendScans(saved.schoolId, saved.routeId, tripId, batch)
      const refused = results.filter((r) => r.result === 'refused')
      // The school's walk-home rule is the one refusal with words of its own.
      const walkHome = refused.some((r) => 'code' in r && r.code === 'TRANSPORT_WALK_HOME_GRADE')
      if (refused.length) window.dispatchEvent(new CustomEvent(REFUSED, { detail: { tripId, walkHome } }))
    } catch (error) {
      if (keepFor(error)) {
        stalled = true
        window.dispatchEvent(new Event(CHANGED))
        return
      }
      window.dispatchEvent(new CustomEvent(REFUSED, { detail: { tripId } }))
    }
    stalled = false
    // The server's answer is read before the sent taps leave the screen.
    await client.invalidateQueries({ queryKey: ['transport-live'] })
    const sent = new Set(batch.map((t) => t.mutationId))
    const now = read(tripId)
    if (now) write(tripId, { ...now, scans: now.scans.filter((t) => !sent.has(t.mutationId)) })
  }
}

export function useScanQueue(schoolId: string | null, routeId: string | undefined, tripId: string | undefined) {
  const client = useQueryClient()
  const [, setVersion] = useState(0)
  const [refusal, setRefusal] = useState<{ tripId: string; walkHome?: boolean } | null>(null)
  const taps = (tripId && read(tripId)?.scans) || []

  /** Sends everything waiting. True when nothing of this trip is left unsent. */
  const flush = useCallback(async (): Promise<boolean> => {
    // A tap made while a send is running waits for it, then goes in the next round.
    while (sending) await sending
    sending = (async () => {
      for (const id of savedTrips()) await sendTrip(id, client)
    })().finally(() => {
      sending = null
    })
    await sending
    return !tripId || !read(tripId)?.scans.length
  }, [tripId, client])

  useEffect(() => {
    const changed = () => setVersion((v) => v + 1)
    const refused = (e: Event) => setRefusal((e as CustomEvent<{ tripId: string; walkHome?: boolean }>).detail)
    const send = () => void flush()
    window.addEventListener(CHANGED, changed)
    window.addEventListener(REFUSED, refused)
    window.addEventListener('online', send)
    const timer = window.setInterval(send, 15_000)
    send()
    return () => {
      window.removeEventListener(CHANGED, changed)
      window.removeEventListener(REFUSED, refused)
      window.removeEventListener('online', send)
      window.clearInterval(timer)
    }
  }, [flush])

  const tap = useCallback(
    async (scans: Omit<Scan, 'at' | 'mutationId'>[]) => {
      if (!scans.length) return true
      if (!schoolId || !routeId || !tripId) return false
      const at = new Date().toISOString()
      const added = scans.map((s) => ({ ...s, at, mutationId: crypto.randomUUID() }))
      write(tripId, { schoolId, routeId, scans: [...(read(tripId)?.scans ?? []), ...added] })
      setRefusal(null)
      return flush()
    },
    [schoolId, routeId, tripId, flush],
  )

  const unsent = unsentCount()
  return { taps, unsent, offline: stalled && unsent > 0, refused: refusal !== null, walkHomeRefused: !!refusal?.walkHome, tap, flush }
}
