import type { CSSProperties, ReactNode } from 'react'
import { SchoolCrest } from './Crest'
import { PAPER, paperColors, pick, type PaperLanguage, type SchoolPaperBrand } from './brand'

export interface NoticeCircularProps {
  brand: SchoolPaperBrand
  lang?: PaperLanguage
  /** "Notice": the paper's kind, at its head line and its foot. */
  kind: string
  /** The day it is dated, in the school's calendar: "February 10, 2027". */
  date: string
  title: ReactNode
  body: ReactNode
  /** Who it is for, with "Please acknowledge" when it asks: "For the families of Bus 2 riders · Please acknowledge". */
  forLine: ReactNode
  /** Nothing written yet: the circular's shape, waiting. */
  blank?: boolean
  /** What a screen reader hears for the whole paper. */
  label: string
  crestLabel: string
}

/**
 * A notice as the school's circular (SP-1): the school's band with its crest,
 * the kind and date, the title, the notice and who it is for, the school's
 * address at its foot. White paper with near-black ink in every theme.
 */
export function NoticeCircular({ brand, lang = 'en', kind, date, title, body, forLine, blank, label, crestLabel }: NoticeCircularProps) {
  const colors = paperColors(brand)
  const style = {
    '--sp-brand': colors.fill,
    '--sp-on': colors.onFill,
    '--sp-ink': colors.ink,
    '--sp-rule': colors.rule,
    '--sp-paper': PAPER.paper,
    '--sp-text': PAPER.ink,
    '--sp-text-soft': PAPER.inkSoft,
    '--sp-text-muted': PAPER.inkMuted,
    '--sp-photo-box': PAPER.photoBox,
  } as CSSProperties
  const motto = pick(brand.motto, lang)
  return (
    <article className="sp-notice dark:[filter:var(--paper-night)]" style={style} lang={lang} aria-label={label}>
      <div className="sp-head" data-surface={colors.fillSurface}>
        <SchoolCrest brand={brand} colors={colors} size={30} label={crestLabel} />
        <div className="sp-sch">
          <b>{pick(brand.name, lang)}</b>
          {motto ? <small>{motto}</small> : null}
        </div>
      </div>
      <div className="sp-nb">
        {blank ? (
          <div aria-hidden="true">
            {[30, 72, 96, 88, 52].map((w, i) => (
              <span key={w} className={i === 1 ? 'sp-ghost sp-ghost-t' : 'sp-ghost'} style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : (
          <>
            <p className="sp-nk">
              <b>{kind}</b>
              <span>{date}</span>
            </p>
            <h3 className="sp-nt">{title}</h3>
            <p className="sp-nx">{body}</p>
            <p className="sp-nf">{forLine}</p>
          </>
        )}
      </div>
      <div className="sp-foot">
        <span>{kind}</span>
        <span>{pick(brand.address, lang)}</span>
      </div>
    </article>
  )
}
