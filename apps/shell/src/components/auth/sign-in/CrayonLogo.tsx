import { useEffect, useRef } from 'react'
import { mountCrayonLogo, type CrayonLogo as CrayonLogoEngine, type CrayonMode } from './crayonLogoEngine'
import { svgGeometrySupported, type MarkPart } from './svg'

export interface CrayonLogoProps {
  /** Which strokes are colored in */
  parts: Record<MarkPart, boolean>
  mode: CrayonMode
  /** Increment to shake the drawing (e.g. after a failed sign-in) */
  shakeSignal: number
  reducedMotion: boolean
  /** Short handwritten line under the logo; decorative, the form carries the real status */
  caption: string
  /**
   * `compact` draws the mark 58px wide with the caption beside it. Phones are
   * always compact (sign-in.css); pass it to compact a card on larger screens.
   */
  size?: 'regular' | 'compact'
}

/**
 * The EdForge mark as a live crayon drawing. Purely decorative: it is hidden
 * from assistive tech, and every state it shows is also expressed by the form
 * (field errors, button label, headings).
 */
export function CrayonLogo({ parts, mode, shakeSignal, reducedMotion, caption, size = 'regular' }: CrayonLogoProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const confettiRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<CrayonLogoEngine | null>(null)
  const latest = useRef({ parts, mode })
  latest.current = { parts, mode }

  useEffect(() => {
    if (!svgRef.current || !confettiRef.current || !svgGeometrySupported()) return
    const engine = mountCrayonLogo(svgRef.current, confettiRef.current, { reducedMotion })
    engine.setParts(latest.current.parts)
    engine.setMode(latest.current.mode)
    engineRef.current = engine
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [reducedMotion])

  useEffect(() => {
    engineRef.current?.setParts(parts)
  }, [parts])

  useEffect(() => {
    engineRef.current?.setMode(mode)
  }, [mode])

  useEffect(() => {
    if (shakeSignal > 0) engineRef.current?.shake()
  }, [shakeSignal])

  return (
    <div className="si-logo" data-size={size}>
      <div className="si-confetti" ref={confettiRef} aria-hidden="true" />
      <svg ref={svgRef} viewBox="-14 -18 228 196" aria-hidden="true" focusable="false" />
      <p className="si-logo-caption" aria-hidden="true">{caption}</p>
    </div>
  )
}
