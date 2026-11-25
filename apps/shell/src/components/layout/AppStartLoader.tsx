/**
 * App-start loader (Block Tower), shown while the signed-in app starts:
 * session and school context loading, the app shell chunk, the sign-in
 * callback. Six crayon blocks drop and stack, fly into the three strokes of
 * the mark, and the mark slides aside for the wordmark.
 *
 * index.html paints the same markup with the first byte (boot-gate.js decides
 * when) and holds its styles (`.ef-boot*`). When React takes over, this
 * component continues that animation from where it is instead of restarting
 * it, and keeps one clock across the loaders of a single start.
 */

import { useEffect, useState, type CSSProperties } from 'react'

const STROKES = ['M52 162 L105 56 Q114 38 132 38 L188 38', 'M120 100 L188 100', 'M120 162 L188 162']

// Block colours and positions are the .ef-b0 … .ef-b5 rules in index.html; three carry letters.
const LETTERS = ['A', '', 'C', '', 'B', '']

declare global {
  interface Window {
    __efBootAt?: number
  }
}

let startedAt: number | null = null
let lastShownAt = 0

/** Where the start animation began, so consecutive loaders of one start share a clock. */
function startTime(): number {
  const now = performance.now()
  if (startedAt === null) startedAt = window.__efBootAt ?? now
  else if (now - lastShownAt > 1000) startedAt = now
  lastShownAt = now
  return startedAt
}

/** True from a signed-in cold load until the app shell mounts. */
export function isAppStarting(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('ef-booting')
}

/** Called by the app shell on mount: later loads use the quiet LoadingScreen. */
export function endAppStart(): void {
  document.documentElement.classList.remove('ef-booting')
}

interface AppStartLoaderProps {
  caption?: string
}

export function AppStartLoader({ caption }: AppStartLoaderProps) {
  const [delay] = useState(() => `${-(performance.now() - startTime()) / 1000}s`)
  useEffect(
    () => () => {
      lastShownAt = performance.now()
    },
    [],
  )
  return (
    <div className="ef-boot" role="status" aria-label="Loading EdForge" style={{ '--ef-boot-delay': delay } as CSSProperties}>
      <div className="ef-boot__stage" aria-hidden="true">
        <div className="ef-boot__slide">
          <div className="ef-boot__tower">
            <svg viewBox="0 0 240 200">
              <g className="ef-boot__mark">
                {STROKES.map((d, i) => (
                  <path key={d} pathLength={1} d={d} className={`ef-s${i}`} />
                ))}
              </g>
            </svg>
            {LETTERS.map((letter, i) => (
              <i key={i} className={`ef-b${i}`}>
                {letter}
              </i>
            ))}
          </div>
        </div>
        <span className="ef-boot__word">EdForge</span>
      </div>
      {caption ? <p className="ef-boot__caption">{caption}</p> : null}
    </div>
  )
}
