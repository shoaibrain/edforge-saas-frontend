/**
 * Taps are kept on this phone first and sent in order, so a lost signal loses nothing (FR-2).
 * Each carries its own mutationId, so sending one twice changes nothing.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isTransientError } from '@edforge/api-client/errors'
import { sendScans } from './helper-api'
import type { Scan } from './helper-model'

const PER_REQUEST = 50

const keyOf = (tripId: string) => `edforge.helper.taps.${tripId}`

function read(tripId: string): Scan[] {
  try {
    return JSON.parse(localStorage.getItem(keyOf(tripId)) ?? '[]') as Scan[]
  } catch {
    return []
  }
}

function write(tripId: string, taps: Scan[]) {
  if (taps.length) localStorage.setItem(keyOf(tripId), JSON.stringify(taps))
  else localStorage.removeItem(keyOf(tripId))
}

export function useScanQueue(schoolId: string | null, routeId: string | undefined, tripId: string | undefined) {
  const client = useQueryClient()
  const [taps, setTaps] = useState<Scan[]>([])
  const [offline, setOffline] = useState(false)
  const [refused, setRefused] = useState(false)
  const sending = useRef<Promise<boolean> | null>(null)

  useEffect(() => {
    setTaps(tripId ? read(tripId) : [])
    setRefused(false)
    setOffline(false)
  }, [tripId])

  /** Sends what is waiting. True when nothing is left unsent and nothing was refused. */
  const flush = useCallback((): Promise<boolean> => {
    if (sending.current) return sending.current
    if (!schoolId || !routeId || !tripId) return Promise.resolve(false)
    const run = async () => {
      let ok = true
      for (let waiting = read(tripId); waiting.length; waiting = read(tripId)) {
        const batch = waiting.slice(0, PER_REQUEST)
        try {
          const { results } = await sendScans(schoolId, routeId, tripId, batch)
          if (results.some((r) => r.result === 'refused')) {
            ok = false
            setRefused(true)
          }
        } catch (error) {
          if (isTransientError(error)) {
            setOffline(true)
            return false
          }
          ok = false
          setRefused(true)
        }
        setOffline(false)
        // The server's answer is read before the sent taps leave the screen.
        await client.invalidateQueries({ queryKey: ['transport-live'] })
        const sent = new Set(batch.map((t) => t.mutationId))
        const rest = read(tripId).filter((t) => !sent.has(t.mutationId))
        write(tripId, rest)
        setTaps(rest)
      }
      return ok
    }
    sending.current = run().finally(() => {
      sending.current = null
    })
    return sending.current
  }, [schoolId, routeId, tripId, client])

  useEffect(() => {
    void flush()
    window.addEventListener('online', flush)
    const timer = window.setInterval(() => void flush(), 15_000)
    return () => {
      window.removeEventListener('online', flush)
      window.clearInterval(timer)
    }
  }, [flush])

  const tap = useCallback(
    (scans: Omit<Scan, 'at' | 'mutationId'>[]) => {
      if (!tripId || !scans.length) return Promise.resolve(true)
      const at = new Date().toISOString()
      const next = [...read(tripId), ...scans.map((s) => ({ ...s, at, mutationId: crypto.randomUUID() }))]
      write(tripId, next)
      setTaps(next)
      setRefused(false)
      return flush()
    },
    [tripId, flush],
  )

  return { taps, offline, refused, tap, flush }
}
