import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { svgGeometrySupported } from '../auth/sign-in/svg'
import { mountPencil } from './pencil'
import './loading-marks.css'

/** Full-page / panel loader: the Pencil mark with a handwritten caption. */
export function PencilLoader({ caption, className }: { caption: string; className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const reducedMotion = Boolean(useReducedMotion())

  useEffect(() => {
    if (!svgRef.current || !svgGeometrySupported()) return
    return mountPencil(svgRef.current, { reducedMotion })
  }, [reducedMotion])

  return (
    <div className={['lm-loader', className].filter(Boolean).join(' ')} role="status" aria-live="polite" aria-busy="true">
      <div className="lm-stage">
        <svg ref={svgRef} viewBox="0 0 240 180" aria-hidden="true" focusable="false" />
      </div>
      <p className="lm-caption">{caption}</p>
    </div>
  )
}
