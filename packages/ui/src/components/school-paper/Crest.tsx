import type { CSSProperties } from 'react'
import { PAPER, monogramOf, paperColors, type PaperColors, type SchoolPaperBrand } from './brand'

/** The shape the monogram sits in when the school has no logo: a rounded square, a shield or a ringed seal. */
export type PaperCrest = 'square' | 'shield' | 'seal'

// Kept beside the crest so brand.ts, the colour maths, stays as it is.
declare module './brand' {
  interface SchoolPaperBrand {
    /** Rounded square when absent. */
    crest?: PaperCrest
  }
}

export interface SchoolCrestProps {
  brand: SchoolPaperBrand
  /** Drawn width and height in px; the plate around it adds 8. */
  size: number
  /** What a screen reader hears, such as "Alder Ridge School logo". */
  label: string
  colors?: PaperColors
}

/** The school's crest on its white plate (kit bundle.js crest): its own logo, or its monogram in a square, shield or seal. */
export function SchoolCrest({ brand, size, label, colors = paperColors(brand) }: SchoolCrestProps) {
  const plate = { width: size + 8, height: size + 8, '--sp-paper': PAPER.paper } as CSSProperties
  if (brand.logoUrl) {
    return (
      <span className="sp-plate" style={plate}>
        <img className="sp-logo" src={brand.logoUrl} alt={label} width={size} height={size} />
      </span>
    )
  }
  const letters = monogramOf(brand)
  const count = Array.from(letters).length
  const fontSize = count > 2 ? 30 : count > 1 ? 36 : 46
  const crest = brand.crest ?? 'square'
  return (
    <span className="sp-plate" style={plate}>
      <svg className="sp-crest" viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={label}>
        {crest === 'shield' ? (
          <>
            <path d="M50 4 L90 16 V48 C90 74 72 90 50 97 C28 90 10 74 10 48 V16 Z" fill={colors.fill} />
            <path
              d="M50 12 L83 22 V48 C83 69 68 82 50 89 C32 82 17 69 17 48 V22 Z"
              fill="none"
              stroke={colors.onFill}
              strokeOpacity=".55"
              strokeWidth="2"
            />
          </>
        ) : crest === 'seal' ? (
          <>
            <circle cx="50" cy="50" r="46" fill={PAPER.paper} stroke={colors.fill} strokeWidth="6" />
            <circle cx="50" cy="50" r="36" fill="none" stroke={colors.fill} strokeWidth="1.5" />
          </>
        ) : (
          <>
            <rect x="4" y="4" width="92" height="92" rx="18" fill={colors.fill} />
            {brand.accent ? <rect x="18" y="74" width="64" height="5" rx="2.5" fill={colors.rule} /> : null}
          </>
        )}
        <text
          x="50"
          y={crest === 'shield' ? 56 : 58}
          textAnchor="middle"
          fontFamily="var(--font-display)"
          fontWeight={650}
          fontSize={fontSize}
          fill={crest === 'seal' ? colors.fill : colors.onFill}
        >
          {letters}
        </text>
      </svg>
    </span>
  )
}
