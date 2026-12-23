import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import {
  monogramOf,
  PAPER,
  paperColors,
  pick,
  type IdCardTemplate,
  type PaperColors,
  type PaperLanguage,
  type SchoolPaperBrand,
} from './brand'

/** One line of the card: a label and its value, already in the paper's language. Reference numbers stay Latin (SP-4). */
export interface IdCardField {
  label: string
  value: string
}

export type IdCardSide = 'front' | 'back' | 'both'

/** The holder: an Ed-Fi Student or Staff. */
export type IdCardHolder = 'student' | 'staff'

export interface IdCardProps {
  brand: SchoolPaperBrand
  kind: IdCardHolder
  /** The holder's name in the paper's language. Empty while a form is still being filled (SP-6). */
  name: string
  /** The same name in the other script. */
  nameAlt?: string
  /** The holder's real photo. Without one the card shows an empty, labelled photo box (or the initials, below), never an avatar. */
  photoUrl?: string | null
  /** Without a photo, print the holder's initials in the photo box instead of leaving it empty and labelled. */
  photoInitials?: boolean
  /** Three or four lines for the front. */
  fields?: IdCardField[]
  /** What a finder or a guard needs: guardian or emergency phone, blood group. */
  back?: IdCardField[]
  /** "Valid until Chaitra 2083", formatted by the caller in the tenant's calendar and digits. */
  validity?: string
  side?: IdCardSide
  template?: IdCardTemplate
  /** The paper's language; defaults to the reader's. A Nepali card can sit in an English screen. */
  lang?: PaperLanguage
  /** Preview width in CSS pixels; the height follows ID-1 (85.6 × 54 mm). */
  width?: number
  /** The viewer may change the school's brand: a school without a logo then gets one line pointing to Settings. */
  canEditBrand?: boolean
  className?: string
}

// The paper keeps its own white in every theme; at night the whole card dims a little (kit .sp-card, --paper-night).
const NIGHT = 'dark:[filter:var(--paper-night)]'

const PRINT_WIDTH_PX = { band: (85.6 / 25.4) * 96, tall: (54 / 25.4) * 96 }
const DEFAULT_WIDTH = { band: 360, tall: 244 }

function paperVars(colors: PaperColors, template: IdCardTemplate, width: number): CSSProperties {
  return {
    width,
    '--sp-brand': colors.fill,
    '--sp-on': colors.onFill,
    '--sp-ink': colors.ink,
    '--sp-rule': colors.rule,
    '--sp-paper': PAPER.paper,
    '--sp-text': PAPER.ink,
    '--sp-text-soft': PAPER.inkSoft,
    '--sp-text-muted': PAPER.inkMuted,
    '--sp-rule-soft': PAPER.rule,
    '--sp-photo-box': PAPER.photoBox,
    '--sp-print-zoom': (PRINT_WIDTH_PX[template] / width).toFixed(4),
  } as CSSProperties
}

function Crest({ brand, colors, size, label }: { brand: SchoolPaperBrand; colors: PaperColors; size: number; label: string }) {
  const plate = { width: size + 8, height: size + 8 }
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

/** The first letters of the first and last names, as a paper prints them in an empty photo box. */
function boxInitials(name: string): string {
  const words = name.replace(/[^\p{L} ]/gu, '').trim().toUpperCase().split(/ +/).filter(Boolean)
  if (words.length === 0) return ''
  return Array.from(words[0]!)[0]! + (words.length > 1 ? Array.from(words[words.length - 1]!)[0]! : '')
}

/** No photo yet: the holder's initials fill the photo box (kit photoOf), never a silhouette or an avatar. */
function InitialsPhoto({ name, label }: { name: string; label: string }) {
  return (
    <svg className="sp-photo" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      <rect width="100" height="100" fill={PAPER.initialsBox} />
      <text x="50" y="63.1" textAnchor="middle" fontFamily="var(--font-sans)" fontWeight={600} fontSize="36" fill={PAPER.initialsInk}>
        {boxInitials(name)}
      </text>
    </svg>
  )
}

function Fields({ fields, className }: { fields: IdCardField[]; className: string }) {
  return (
    <dl className={className}>
      {fields.map((f) => (
        <div className="sp-f" key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value.trim() ? f.value : '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * An ID card as the school hands it out (SP-1..SP-6): ID-1 at true
 * proportions, `band` (landscape) or `tall` (portrait), front and back, in the
 * school's own colour, crest, names, motto and address. The paper stays white
 * with near-black ink in every theme and marks itself `data-surface` so the
 * chrome's glass frosts over it (DK-7).
 */
export function IdCard({
  brand,
  kind,
  name,
  nameAlt,
  photoUrl,
  photoInitials = false,
  fields = [],
  back = [],
  validity,
  side = 'both',
  template: templateProp,
  lang: langProp,
  width: widthProp,
  canEditBrand = false,
  className,
}: IdCardProps) {
  const { t, i18n } = useTranslation('common')
  const lang: PaperLanguage = langProp ?? (i18n.language?.startsWith('ne') ? 'ne' : 'en')
  // `lng` also fetches the paper language's strings when the reader's is the other one (Nepali is a lazy chunk).
  const { t: paperT } = useTranslation('common', { lng: lang })
  const p = (key: string, options: Record<string, unknown> = {}) => paperT(`schoolPaper.${key}`, options)
  const template = templateProp ?? brand.template ?? 'band'
  const tall = template === 'tall'
  const width = widthProp ?? DEFAULT_WIDTH[template]
  const colors = paperColors(brand)
  const style = paperVars(colors, template, width)
  const school = pick(brand.name, lang)
  const motto = pick(brand.motto, lang)
  const address = pick(brand.address, lang)
  const cardName = p(kind === 'staff' ? 'staffCard' : 'studentCard')
  const holder = name.trim()
  const crestLabel = p('logo', { school })
  const otherLang: PaperLanguage = lang === 'ne' ? 'en' : 'ne'

  const head: ReactNode = (
    <div className="sp-head" data-surface={colors.fillSurface}>
      <Crest brand={brand} colors={colors} size={tall ? 38 : 34} label={crestLabel} />
      <div className="sp-sch">
        <b>{school}</b>
        {motto ? <small>{motto}</small> : null}
      </div>
    </div>
  )

  const front = (
    <div
      className={cn('sp-card', `sp-${template}`, NIGHT)}
      style={style}
      lang={lang}
      data-surface="light"
      role="group"
      aria-label={`${cardName}, ${holder || p('name')}`}
    >
      {head}
      <div className="sp-body">
        {photoUrl ? (
          <img className="sp-photo" src={photoUrl} alt={holder ? p('photoOf', { name: holder }) : p('photo')} />
        ) : photoInitials && holder ? (
          <InitialsPhoto name={holder} label={p('noPhoto')} />
        ) : (
          <span className="sp-photo sp-nophoto" data-testid="sp-photo-box" role="img" aria-label={p('noPhoto')}>
            {p('photo')}
          </span>
        )}
        <div className="sp-who">
          <b className="sp-name" {...(holder ? {} : { 'data-empty': '' })}>
            {holder || p('name')}
          </b>
          {nameAlt?.trim() ? (
            <span className="sp-alt" lang={otherLang}>
              {nameAlt}
            </span>
          ) : null}
          {fields.length > 0 ? <Fields className="sp-fs" fields={fields} /> : null}
        </div>
      </div>
      <div className="sp-foot">
        <span>{cardName}</span>
        {validity ? <span>{validity}</span> : null}
      </div>
    </div>
  )

  const reverse = (
    <div
      className={cn('sp-card', 'sp-back', `sp-${template}`, NIGHT)}
      style={style}
      lang={lang}
      data-surface="light"
      role="group"
      aria-label={p('back', { card: cardName })}
    >
      {back.length > 0 ? <Fields className="sp-bf" fields={back} /> : null}
      <p className="sp-ret">
        {p('returnTo')}
        <br />
        <b>{school}</b>
        {address ? (
          <>
            <br />
            {address}
          </>
        ) : null}
      </p>
      <div className="sp-sign">
        <i />
        <span>{p('principal')}</span>
      </div>
    </div>
  )

  return (
    <div className={cn('sp-paper', className)}>
      {side === 'front' ? front : side === 'back' ? reverse : (
        <div className="sp-pair">
          {front}
          {reverse}
        </div>
      )}
      {canEditBrand && !brand.logoUrl ? <p className="sp-hint">{t('schoolPaper.addLogo')}</p> : null}
    </div>
  )
}
