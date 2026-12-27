import { useMemo } from 'react'
import { qrModules } from './qr-code'
import { standInModules } from './check-code'

export interface CheckCodeProps {
  /** The paper's check address, `checkAddress(origin, token)`. Absent on a preview: the design's stand-in pattern. */
  url?: string
  /** The stand-in's seed, so two previews on one screen differ (the design's qr(n)). */
  seed?: number
  /** The line under the code. */
  caption: string
  className?: string
}

/**
 * The check code printed on every school paper (SP-3), with its line under it. The code is ink on the paper's white in
 * both themes, a module of margin as the design draws it; the paper's own margin is the rest of the quiet zone.
 */
export function CheckCode({ url, seed, caption, className }: CheckCodeProps) {
  const drawn = useMemo(() => {
    const grid = (url ? qrModules(url) : null) ?? standInModules(seed)
    const d = grid.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
    return { d, size: grid.length }
  }, [url, seed])
  return (
    <div className={className ? `sp-check ${className}` : 'sp-check'}>
      <svg viewBox={`-1 -1 ${drawn.size + 2} ${drawn.size + 2}`} className="sp-qr" aria-hidden="true" shapeRendering="crispEdges">
        <rect x={-1} y={-1} width={drawn.size + 2} height={drawn.size + 2} />
        <path d={drawn.d} />
      </svg>
      <span>{caption}</span>
    </div>
  )
}
