import { useEffect, useRef } from 'react'
import type { TimeOfDay } from '../../../lib/greeting'
import { mountSchoolTown, TOWN_VIEWBOX, type SchoolTown } from './schoolTown'
import { svgGeometrySupported } from './svg'

export interface SchoolTownSceneProps {
  timeOfDay: TimeOfDay
  letters: readonly [string, string, string]
  devanagari: boolean
  reducedMotion: boolean
  /** Play the drop-in arrival (once per browser session, decided by the caller) */
  arrival?: boolean
  /** Pointer parallax; the town only applies it on a desktop with a fine pointer */
  parallax?: boolean
  /** While signing in, the school's windows light up one by one */
  busy?: boolean
  className?: string
}

const PARALLAX_QUERY = '(min-width: 1000px) and (pointer: fine)'

/**
 * The school town: one wide drawing along the bottom of a signed-out page.
 * Decorative, so it is hidden from assistive tech.
 */
export function SchoolTownScene({
  timeOfDay,
  letters,
  devanagari,
  reducedMotion,
  arrival = false,
  parallax = false,
  busy = false,
  className,
}: SchoolTownSceneProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const townRef = useRef<SchoolTown | null>(null)
  const latest = useRef({ timeOfDay, letters, devanagari, busy, arrival })
  latest.current = { timeOfDay, letters, devanagari, busy, arrival }

  useEffect(() => {
    if (!svgRef.current || !svgGeometrySupported()) return
    const town = mountSchoolTown(svgRef.current, {
      reducedMotion,
      arrival: latest.current.arrival,
      parallax: parallax && window.matchMedia(PARALLAX_QUERY).matches,
    })
    town.setTimeOfDay(latest.current.timeOfDay)
    town.setLetters(latest.current.letters, latest.current.devanagari)
    town.setBusy(latest.current.busy)
    townRef.current = town
    return () => {
      town.destroy()
      townRef.current = null
    }
  }, [reducedMotion, parallax])

  useEffect(() => {
    townRef.current?.setTimeOfDay(timeOfDay)
  }, [timeOfDay])

  const letterKey = letters.join('')
  useEffect(() => {
    townRef.current?.setLetters(latest.current.letters, latest.current.devanagari)
  }, [letterKey, devanagari])

  useEffect(() => {
    townRef.current?.setBusy(busy)
  }, [busy])

  return (
    <svg
      ref={svgRef}
      className={className ? `si-town ${className}` : 'si-town'}
      viewBox={TOWN_VIEWBOX}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    />
  )
}
