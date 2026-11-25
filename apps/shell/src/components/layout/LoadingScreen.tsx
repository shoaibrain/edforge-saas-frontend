/**
 * Loading Screen
 *
 * The EdForge app-start loader (Block Tower): six crayon blocks drop and stack,
 * fly into the three strokes of the mark, and the mark slides aside for the
 * wordmark. The same markup is inlined in index.html, which paints it with the
 * first byte; its styles live there too (`.ef-boot*`), so this component and
 * the cold-start loader stay identical.
 */

import { useTranslation } from '@edforge/i18n'

const STROKES = ['M52 162 L105 56 Q114 38 132 38 L188 38', 'M120 100 L188 100', 'M120 162 L188 162']

// Block colours and positions are the .ef-b0 … .ef-b5 rules in index.html; three carry letters.
const LETTERS = ['A', '', 'C', '', 'B', '']

interface LoadingScreenProps {
  message?: string
}

export function LoadingScreen({ message }: LoadingScreenProps) {
  const { t } = useTranslation('errors')
  return (
    <div className="ef-boot ef-boot--inline" role="status">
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
      <p className="ef-boot__caption">{message || t('loadingModule')}</p>
    </div>
  )
}
