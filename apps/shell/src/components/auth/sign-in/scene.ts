/** Shared by the signed-out frames (AuthLayout, PublicLayout). */

import { useEffect, useState } from 'react'
import { getTimeOfDay, type TimeOfDay } from '../../../lib/greeting'

export const LATIN_LETTERS = ['A', 'B', 'C'] as const
export const DEVANAGARI_LETTERS = ['क', 'ख', 'ग'] as const

/** The time of day on this device, refreshed every minute: it picks the sky and the greeting. */
export function useTimeOfDay(): TimeOfDay {
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(getTimeOfDay)
  useEffect(() => {
    const id = window.setInterval(() => setTimeOfDay(getTimeOfDay()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return timeOfDay
}
