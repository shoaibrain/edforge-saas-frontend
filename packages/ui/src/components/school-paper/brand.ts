import { initialsOf } from '../Monogram'

/**
 * A school's brand as its papers wear it (SP-1, SP-3, SP-5). The school owns
 * this data; it is never a theme of the app.
 *
 * The identity API carries `School.name`, `School.logoUrl` and
 * `School.branding` (`formalName`, `addressLines`, `phone`, `tagline`,
 * `colorPalette.primary|accent`). It has no second-script name, motto or
 * address, no monogram and no template, so those arrive as props.
 */
export type PaperLanguage = 'en' | 'ne'

export type LocalizedText = Partial<Record<PaperLanguage, string>>

export type IdCardTemplate = 'band' | 'tall'

/** The shape the monogram sits in when the school has no logo: a rounded square, a shield or a ringed seal. */
export type PaperCrest = 'square' | 'shield' | 'seal'

export interface SchoolPaperBrand {
  name: LocalizedText
  motto?: LocalizedText
  address?: LocalizedText
  /** `#RRGGBB`, the school's own colour. */
  color: string
  /** `#RRGGBB`, the school's second colour (a rule under the fields, a bar under the monogram). */
  accent?: string
  logoUrl?: string | null
  /** What to draw when there is no logo; derived from the name when absent. */
  monogram?: string
  template?: IdCardTemplate
  /** Rounded square when absent. */
  crest?: PaperCrest
}

/** The paper's own colours: white paper, near-black ink, so it prints on any printer (SP-3). */
export const PAPER = {
  paper: '#ffffff',
  ink: '#1c1a17',
  inkSoft: '#4a4640',
  inkMuted: '#5b564e',
  rule: '#8c867c',
  photoBox: '#e6e6e3',
  photoBoxEdge: '#8c867c',
  onLight: '#1a1814',
  /** A photo box with no photo holds the holder's initials on this ground, in this ink. */
  // guardrail-allow style/colour-literal: printed paper keeps its own grey in every theme (kit photoOf, SP-3)
  initialsBox: '#e6e9ea',
  // guardrail-allow style/colour-literal: printed paper keeps its own ink in every theme (kit photoOf, SP-3)
  initialsInk: '#55606a',
  /** The crop gap drawn around each card on a printer's sheet. */
  // guardrail-allow style/colour-literal: the crop gap is printed, the same in every theme (kit .idc-slot)
  cropMark: '#c8c2b8',
  black: '#000000',
} as const

/** A letter sheet lying on the screen: the same lift in every theme (the night filter dims it). */
export const SHEET_SHADOW = '0 0 0 .5px rgba(0,0,0,.16), 0 2px 4px rgba(0,0,0,.06), 0 16px 40px rgba(0,0,0,.10)'

const HEX = /^#[0-9a-f]{6}$/i

export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && HEX.test(value)
}

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const x = relativeLuminance(a)
  const y = relativeLuminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

function shade(hex: string, factor: number): string {
  return `#${channels(hex)
    .map((v) => Math.round(v * factor).toString(16).padStart(2, '0'))
    .join('')}`
}

const MIN_TEXT_CONTRAST = 4.5

/** The brand colour, darkened in 10% steps until words in it read at 4.5:1 on the paper. */
export function inkOnPaper(color: string): string {
  if (!isHexColor(color)) return PAPER.ink
  let ink = color.toLowerCase()
  for (let step = 0; step < 40 && contrastRatio(ink, PAPER.paper) < MIN_TEXT_CONTRAST; step++) ink = shade(ink, 0.9)
  return contrastRatio(ink, PAPER.paper) >= MIN_TEXT_CONTRAST ? ink : PAPER.ink
}

/**
 * Words on a fill of the brand colour: white when white reads at 4.5:1, else
 * near-black; a mid grey that neither reaches gets pure black, which always does.
 */
export function inkOnFill(color: string): string {
  if (!isHexColor(color)) return PAPER.paper
  if (contrastRatio(PAPER.paper, color) >= MIN_TEXT_CONTRAST) return PAPER.paper
  return contrastRatio(PAPER.onLight, color) >= MIN_TEXT_CONTRAST ? PAPER.onLight : PAPER.black
}

export interface PaperColors {
  /** The fill of the band: the school's colour as it chose it. */
  fill: string
  /** Words on that fill. */
  onFill: string
  /** Words in the brand colour on white paper. */
  ink: string
  /** The rule under the fields and the bar under a monogram. */
  rule: string
  /** Whether the band reads as a dark or a light surface, for the chrome's glass (DK-7). */
  fillSurface: 'dark' | 'light'
}

export function paperColors(brand: Pick<SchoolPaperBrand, 'color' | 'accent'>): PaperColors {
  const fill = isHexColor(brand.color) ? brand.color.toLowerCase() : PAPER.ink
  const onFill = inkOnFill(fill)
  return {
    fill,
    onFill,
    ink: inkOnPaper(fill),
    rule: isHexColor(brand.accent) ? brand.accent.toLowerCase() : fill,
    fillSurface: onFill === PAPER.paper ? 'dark' : 'light',
  }
}

const DEVANAGARI = /^[\u0900-\u097F]/

/** The school's text in the paper's language, else the other one. */
export function pick(text: LocalizedText | undefined, lang: PaperLanguage): string {
  if (!text) return ''
  return (lang === 'ne' ? (text.ne ?? text.en) : (text.en ?? text.ne)) ?? ''
}

/**
 * The letters a school without a logo is drawn with (SP-3): its own monogram,
 * else the first Devanagari letter of a Nepali-only name, else up to three
 * initials of its English name ("Scoggins Middle School" → "SMS").
 */
export function monogramOf(brand: Pick<SchoolPaperBrand, 'monogram' | 'name'>): string {
  if (brand.monogram?.trim()) return brand.monogram.trim()
  const en = brand.name.en?.trim()
  if (en && !DEVANAGARI.test(en)) return initialsOf(en, 3)
  const ne = (brand.name.ne ?? en ?? '').trim()
  return Array.from(ne)[0] ?? ''
}

/** What the identity API knows about a school, in the shape `SchoolPaperBrand` needs. */
export interface SchoolBrandSource {
  name: string
  logoUrl?: string
  branding?: {
    formalName?: string
    addressLines?: string[]
    phone?: string
    tagline?: string
    colorPalette?: { primary: string; accent: string }
  }
}

/**
 * Brand from the identity API's `School` (+ `branding`). Words the API keeps
 * in one language only fill `en`; the second-script name, motto and address,
 * the monogram and the template are passed in `extra` until Settings > School
 * > Brand and documents stores them.
 */
export function brandFromSchool(
  school: SchoolBrandSource,
  fallbackColor: string,
  extra: Partial<SchoolPaperBrand> = {},
): SchoolPaperBrand {
  const b = school.branding
  const address = [b?.addressLines?.join(', '), b?.phone].filter(Boolean).join(' · ')
  const name = b?.formalName ?? school.name
  const inScript = (text: string): LocalizedText => (DEVANAGARI.test(text) ? { ne: text } : { en: text })
  return {
    color: b?.colorPalette?.primary ?? fallbackColor,
    accent: b?.colorPalette?.accent,
    logoUrl: school.logoUrl,
    ...extra,
    name: { ...inScript(name), ...extra.name },
    motto: b?.tagline || extra.motto ? { ...(b?.tagline ? inScript(b.tagline) : {}), ...extra.motto } : undefined,
    address: address || extra.address ? { ...(address ? inScript(address) : {}), ...extra.address } : undefined,
  }
}
