/**
 * App-start loader (Block Tower), shown while the signed-in app starts:
 * session and school context loading, the app shell chunk, the sign-in
 * callback. Six crayon blocks drop and stack, fly into the three strokes of
 * the mark, and the mark slides aside for the wordmark.
 *
 * On a signed-in cold load, index.html paints the same loader (#ef-boot,
 * outside #root, styles `.ef-boot*`) with the first byte, and it stays up
 * while React starts. Loaders mounted during that start draw nothing, so the
 * animation never restarts; the overlay fades out once the app has rendered
 * something other than a loader. After a sign-in there is no overlay, and this
 * component draws the loader itself, one clock across consecutive loaders.
 */

import { useEffect, useState, type CSSProperties } from 'react'

const STROKES = ['M52 162 L105 56 Q114 38 132 38 L188 38', 'M120 100 L188 100', 'M120 162 L188 162']

// Block colours and positions are the .ef-b0 … .ef-b5 rules in index.html; three carry letters.
const LETTERS = ['A', '', 'C', '', 'B', '']

let mounted = 0
let startedAt = 0
let lastUnmountAt = -Infinity

/** True from a signed-in cold load until the app has rendered past its loaders. */
export function isAppStarting(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('ef-booting')
}

/** Fades out the index.html loader. Later loads use the quiet LoadingScreen. */
export function endAppStart(): void {
  const root = document.documentElement
  if (!root.classList.contains('ef-booting')) return
  root.classList.replace('ef-booting', 'ef-boot-ending')
  window.setTimeout(() => {
    root.classList.remove('ef-boot-ending')
    document.getElementById('ef-boot')?.remove()
  }, 300)
}

/** Ends the start once no app-start loader is on screen (run after each route render). */
export function settleAppStart(): void {
  window.setTimeout(() => {
    if (mounted === 0) endAppStart()
  }, 0)
}

interface AppStartLoaderProps {
  caption?: string
}

export function AppStartLoader({ caption }: AppStartLoaderProps) {
  const [coveredByBoot] = useState(() => isAppStarting() && !caption)
  const [delay] = useState(() => {
    const now = performance.now()
    if (mounted === 0 && now - lastUnmountAt > 1000) startedAt = now
    return `${-(now - startedAt) / 1000}s`
  })

  useEffect(() => {
    mounted += 1
    if (caption) endAppStart()
    return () => {
      mounted -= 1
      lastUnmountAt = performance.now()
      settleAppStart()
    }
  }, [caption])

  if (coveredByBoot) return <span className="sr-only" role="status">Loading EdForge</span>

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
