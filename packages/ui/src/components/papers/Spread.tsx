import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ratioOf } from './kinds'
import { across, atRest, calm, EASE, useDevice, useLayer } from './layer'
import { Tile } from './Tile'
import type { Face, DocStatus } from './types'

export interface SpreadItem {
  id: string
  kind: string
  face: Face
  /** Whose paper it is: what the find looks in. */
  name: string
  line?: string
  status?: DocStatus
}

export interface SpreadGroup {
  name?: string
  items: SpreadItem[]
}

export interface SpreadProps {
  title: string
  meta?: string
  /** Header actions before Close, such as Print all. */
  actions?: ReactNode
  groups: SpreadGroup[]
  /** The find field's words, when there are more than 12. */
  find?: string
  /** The stack it opened from: the papers are dealt from it and gathered back, and focus returns to it. */
  from(): HTMLElement | null
  onOpen?(item: SpreadItem, all: SpreadItem[], tile: HTMLButtonElement): void
  onClose(): void
}

/** A stack laid out: every paper of the set on the table, by group, with a find past a dozen. */
export function Spread({ title, meta, actions, groups, find, from, onOpen, onClose }: SpreadProps) {
  const { t } = useTranslation('common')
  const device = useDevice()
  const ph = device === 'phone'
  const all = useMemo(() => groups.flatMap((g) => g.items), [groups])
  const [q, setQ] = useState('')
  const el = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const first = groups[0]?.items[0]
  const W = ph ? across(3, 14, 32) : device === 'ipad' ? 130 : 142
  const H = ph ? Math.round(W / ratioOf(first?.kind ?? 'other')) : device === 'ipad' ? 168 : 184

  /* The papers travel from the stack to their places, the first rows only; the rest are simply there. */
  const deal = useCallback(
    (back: boolean): Animation | null => {
      const root = el.current
      const src = from()?.querySelector('.ed-leaf')
      if (calm() || !src || !root || typeof root.animate !== 'function') return null
      const a = atRest(src)
      const direction = back ? 'reverse' : 'normal'
      if (a.bottom < 0 || a.top > innerHeight) return root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, direction, fill: 'both' })
      const last = root.animate([{ backgroundColor: 'transparent' }, {}], { duration: back ? 280 : 380, direction, fill: back ? 'both' : 'none' })
      root.querySelectorAll('header,.ed-find,.ed-laid h2,.ed-cap').forEach((x) =>
        x.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: back ? 200 : 380, direction, fill: back ? 'both' : 'none' }),
      )
      let n = 0
      root.querySelectorAll<HTMLElement>('.ed-doc').forEach((d) => {
        const leaf = d.querySelector('.ed-leaf')
        const stand = d.querySelector<HTMLElement>('.ed-stand')
        if (!leaf || !stand) return
        const b = leaf.getBoundingClientRect()
        if (b.top > innerHeight || b.bottom < 0) return
        if (n++ > 23) {
          d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: back ? 0 : 160, direction, fill: 'both' })
          return
        }
        d.style.zIndex = String(40 - n)
        const x = stand.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.height / b.height})` }, { transform: 'none' }], {
          duration: back ? 260 : 300,
          delay: back ? 0 : Math.min(n * 5, 80),
          easing: EASE,
          direction,
          fill: 'both',
        })
        stand.style.transformOrigin = `${b.left - d.getBoundingClientRect().left}px ${b.top - stand.getBoundingClientRect().top}px`
        if (!back)
          x.onfinish = () => {
            x.cancel()
            d.style.zIndex = ''
          }
      })
      return last
    },
    [from],
  )

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    const end = () => {
      const f = from()
      onClose()
      f?.focus({ preventScroll: true })
    }
    const a = deal(true)
    if (a) a.onfinish = end
    else end()
  }, [deal, from, onClose])

  useLayer(el, close)
  useLayoutEffect(() => {
    deal(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const term = q.trim().toLowerCase()
  const shown = (x: SpreadItem) => !term || x.name.toLowerCase().includes(term)
  const any = all.some(shown)

  return createPortal(
    <div ref={el} className={`ed-read ed-spread ${device}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <header>
        <div>
          <b>{title}</b>
          <small>{meta ?? ''}</small>
        </div>
        {actions}
        <button type="button" className="ed-x" aria-label={t('papers.close')} onClick={close}>
          <X className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      <div ref={box} className="ed-laid">
        {all.length > 12 ? (
          <label className="ed-find">
            <span className="ef-sr">{t('papers.findByName')}</span>
            {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the kit's find field on the spread, drawn by .ed-find input as the design draws it */}
            <input
              type="search"
              placeholder={find ?? t('papers.findByName')}
              autoComplete="off"
              onInput={(e) => {
                setQ(e.currentTarget.value)
                if (box.current) box.current.scrollTop = 0
              }}
            />
          </label>
        ) : null}
        {groups.map((g, i) => {
          const n = g.items.filter(shown).length
          return (
            <section key={g.name ?? i} aria-label={g.name} hidden={!n}>
              {g.name ? (
                <h2>
                  {g.name} <span>{g.items.length}</span>
                </h2>
              ) : null}
              <div className="ed-shelf">
                {g.items.map((x) => {
                  const wide = ratioOf(x.kind) > 1
                  return (
                    <Tile
                      key={x.id}
                      kind={x.kind}
                      face={x.face}
                      name={x.name}
                      line={x.line}
                      status={x.status}
                      size={wide ? { w: W } : { h: H }}
                      stand={H}
                      min={W}
                      hidden={!shown(x)}
                      onOpen={(e) => onOpen?.(x, all, e.currentTarget)}
                    />
                  )
                })}
              </div>
            </section>
          )
        })}
        <p className="ed-none" hidden={any}>
          {t('papers.noOneByThatName')}
        </p>
      </div>
    </div>,
    document.body,
  )
}
