import { useEffect, useRef, type ReactNode } from 'react'
import type { TimeOfDay } from '../../../lib/greeting'
import { mountSchoolTown, type SchoolTown } from './schoolTown'
import { svgGeometrySupported } from './svg'

export interface SchoolTownSceneProps {
  timeOfDay: TimeOfDay
  letters: readonly [string, string, string]
  devanagari: boolean
  reducedMotion: boolean
  /** Brand row and greeting copy, rendered above the town */
  children: ReactNode
}

/** The left-hand panel of the sign-in page: sky, greeting, and the toy-block school town. */
export function SchoolTownScene({ timeOfDay, letters, devanagari, reducedMotion, children }: SchoolTownSceneProps) {
  const sceneRef = useRef<HTMLElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const townRef = useRef<SchoolTown | null>(null)
  const latest = useRef({ timeOfDay, letters, devanagari })
  latest.current = { timeOfDay, letters, devanagari }

  useEffect(() => {
    if (!svgRef.current || !svgGeometrySupported()) return
    const town = mountSchoolTown(svgRef.current, { reducedMotion, parallaxTarget: sceneRef.current })
    town.setTimeOfDay(latest.current.timeOfDay)
    town.setLetters(latest.current.letters, latest.current.devanagari)
    townRef.current = town
    return () => {
      town.destroy()
      townRef.current = null
    }
  }, [reducedMotion])

  useEffect(() => {
    townRef.current?.setTimeOfDay(timeOfDay)
  }, [timeOfDay])

  const letterKey = letters.join('')
  useEffect(() => {
    townRef.current?.setLetters(latest.current.letters, latest.current.devanagari)
  }, [letterKey, devanagari])

  return (
    <section ref={sceneRef} className="si-scene" data-tod={timeOfDay}>
      {children}
      <svg
        ref={svgRef}
        className="si-town"
        viewBox="0 0 640 360"
        preserveAspectRatio="xMidYMax meet"
        aria-hidden="true"
        focusable="false"
      />
    </section>
  )
}
