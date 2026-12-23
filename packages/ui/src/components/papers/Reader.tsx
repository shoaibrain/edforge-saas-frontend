import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { kindOf, ratioOf } from './kinds'
import { calm, canAnimate, EASE, useLayer } from './layer'
import { Preview } from './Preview'
import type { Face, PageImage } from './types'

/** Where a value was read on a page: a box in fractions of the page (0 to 1). */
export interface PageMark {
  id: string
  page: number
  x: number
  y: number
  w: number
  h: number
}

export interface ReaderDoc {
  kind: string
  face: Face
  title: string
  meta?: string
  /** The side: Facts, a Question or actions. */
  side?: ReactNode
  /** Where each fact was read, so the phone can come close to it. */
  marks?: PageMark[]
  /** The fact being asked about: on a phone the page opens close up on it. */
  ask?: string
}

export interface ReaderProps {
  /** One document, or a set to step through one at a time. */
  docs: ReaderDoc[]
  at?: number
  /** The tile it opened from, for the set member now shown: the page flies from it and focus goes back to it. */
  from(at: number): HTMLElement | null
  onClose(): void
  onMove?(at: number): void
  onDownload?(doc: ReaderDoc): void
}

type Device = 'phone' | 'ipad' | 'desktop'

/* The tile is measured as it stands at rest: on touch React opens the reader while the tile is still pressed (scaled), which the kit never sees. */
function atRest(src: Element) {
  const a = src.getBoundingClientRect()
  const on = src.closest<HTMLElement>('.ed-stand > *')
  const r = on?.getBoundingClientRect()
  const s = on && r && on.offsetWidth ? r.width / on.offsetWidth : 1
  if (!r || Math.abs(s - 1) < 0.001) return a
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  return { left: cx + (a.left - cx) / s, top: cy + (a.top - cy) / s, width: a.width / s }
}

const ReaderShow = createContext<{ show(id: string): void; shown: string | null }>({ show: () => {}, shown: null })

function pagesOf(face: Face): Face[] {
  if (face.is === 'ready' && face.pages.length > 1) return face.pages.map((p: PageImage) => ({ is: 'ready', pages: [p] }))
  return [face]
}

/** The document full size, with a side for Facts, a Question or actions. Pages turn; a set steps. */
export function Reader({ docs, at: start = 0, from, onClose, onMove, onDownload }: ReaderProps) {
  const { t } = useTranslation('common')
  const bp = useBreakpoint()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const device: Device = bp === 'phone' ? 'phone' : touch ? 'ipad' : 'desktop'
  const ph = device === 'phone'
  const set = docs.length > 1
  const [at, setAt] = useState(start)
  const cur = docs[at]
  const pages = pagesOf(cur.face)
  const many = !set && pages.length > 1
  const sideW = device === 'ipad' ? 360 : 380
  const rail = many && !ph ? 112 : 0
  const [{ W, H }] = useState(() => ({ W: innerWidth, H: innerHeight }))
  const [near, setNear] = useState(0)
  const [raw, setRaw] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const el = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const side = useRef<HTMLElement>(null)
  const stepDir = useRef(0)
  const closing = useRef(false)

  const width = () => {
    const R = ratioOf(cur.kind)
    const bw = ph ? W - 32 : W - sideW - rail - 72
    const w = Math.round(ph ? bw : Math.min(bw, (H - 116) * R, R > 1.5 ? 620 : R > 1 ? 1000 : 9999))
    return ph && kindOf(cur.kind).shape === 'slip' ? Math.round(bw * 0.86) : w
  }
  const home = useCallback(() => from(at), [from, at])

  const fly = useCallback(
    (back: boolean) => {
      const f = home()
      const src = f && (f.querySelector('.ed-leaf') ?? (f.matches('.ed-leaf') ? f : null))
      const pg = view.current?.firstElementChild as HTMLElement | null
      if (calm() || !src || !canAnimate(pg) || !el.current) return null
      const a = atRest(src)
      const b = pg.getBoundingClientRect()
      const direction = back ? 'reverse' : 'normal'
      pg.style.transformOrigin = '0 0'
      pg.style.zIndex = '2'
      el.current.querySelectorAll('header,.ed-side,.ed-rail').forEach((x) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, direction, fill: 'both' }))
      el.current.animate([{ backgroundColor: 'transparent' }, {}], { duration: 260, direction, fill: 'both' })
      return pg.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: back ? 260 : 380, easing: EASE, direction, fill: 'both' })
    },
    [home],
  )

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    const v = view.current
    if (v) {
      if (many) v.scrollTop = 0
      else v.style.overflow = 'visible'
    }
    const end = () => {
      const f = home()
      onClose()
      f?.focus({ preventScroll: true })
    }
    const a = fly(true)
    if (a) a.onfinish = end
    else end()
  }, [fly, home, many, onClose])

  const closer = useCallback(
    (id?: string) => {
      setNear(id ? Math.round(width() * 2.1) : 0)
      if (!id) return
      requestAnimationFrame(() => {
        const v = view.current
        const m = cur.marks?.find((x) => x.id === id)
        const leaf = v?.children[m?.page ?? 0] as HTMLElement | undefined
        if (!v || !m || !leaf) return
        const a = leaf.getBoundingClientRect()
        const b = v.getBoundingClientRect()
        v.scrollLeft += a.left + (m.x + m.w / 2) * a.width - b.left - b.width / 2
        v.scrollTop += a.top + (m.y + m.h / 2) * a.height - b.top - b.height / 2
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- width() and the page's marks are read from refs at call time; the close-up is rebuilt only when the page, its size or the device changes
    [cur, W, H, device],
  )

  const turnTo = (n: number) => {
    if (!set || !docs[n]) return
    stepDir.current = n > at ? 1 : -1
    setAt(n)
    setRaw(false)
    setNear(0)
    setShown(null)
    if (side.current) side.current.scrollTop = 0
    if (view.current) view.current.scrollTop = 0
    onMove?.(n)
  }

  useLayer(el, close, (e) => {
    if (!set) return
    if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      turnTo(at + 1)
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      turnTo(at - 1)
    }
  })

  useLayoutEffect(() => {
    const v = view.current
    if (!v) return
    if (!many) v.style.overflow = 'visible'
    const rest = () => {
      v.style.overflow = ''
      if (ph && cur.ask) closer(cur.ask)
    }
    const go = fly(false)
    if (go) {
      go.onfinish = () => {
        go.cancel()
        rest()
      }
    } else setTimeout(rest)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the reader flies in once, from where its paper lay when it opened
  }, [])

  useLayoutEffect(() => {
    const d = stepDir.current
    stepDir.current = 0
    const pg = view.current?.firstElementChild
    if (!d || calm() || !canAnimate(pg)) return
    pg.animate([{ opacity: 0, transform: `translateX(${d * 36}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE })
  }, [at])

  const turn = (i: number) => {
    const v = view.current
    const leaf = v?.children[i] as HTMLElement | undefined
    if (v && leaf) v.scrollTo({ top: leaf.offsetTop - 28, behavior: calm() ? 'auto' : 'smooth' })
  }
  const onScroll = () => {
    const v = view.current
    if (!rail || !v) return
    const m = v.scrollTop + v.clientHeight / 2
    let n = 0
    ;[...v.children].forEach((x, i) => {
      if ((x as HTMLElement).offsetTop <= m) n = i
    })
    setPage(n)
  }

  const show = (id: string) => {
    if (ph) closer(id)
    setShown(id)
    if (many) {
      const m = cur.marks?.find((x) => x.id === id)
      if (m) turn(m.page)
    }
  }

  const taken = cur.face.is === 'ready' && !!cur.face.taken
  const w = near || width()
  const step = set ? (
    <>
      <button type="button" className="ed-x" aria-label={t('papers.previous')} disabled={!docs[at - 1]} onClick={() => turnTo(at - 1)}>
        <ChevronLeft className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button type="button" className="ed-x" aria-label={t('papers.next')} disabled={!docs[at + 1]} onClick={() => turnTo(at + 1)}>
        <ChevronRight className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </>
  ) : null
  const meta = set ? `${t('papers.nOf', { n: at + 1, total: docs.length })}${ph ? '' : ` · ${cur.meta ?? ''}`}` : (cur.meta ?? '')

  return createPortal(
    <div
      ref={el}
      className={`ed-read ${device}${rail ? ' many' : ''}${near ? ' near' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={cur.title}
      tabIndex={-1}
      onMouseOver={
        !many && !ph
          ? (e) => {
              const b = (e.target as HTMLElement).closest<HTMLElement>('[data-show]')
              if (b?.dataset.show) show(b.dataset.show)
            }
          : undefined
      }
    >
      <header>
        <div aria-live="polite">
          <b>{cur.title}</b>
          <small>{meta}</small>
        </div>
        {ph ? (
          <>
            <button type="button" className="ef-btn plain ed-whole" onClick={() => closer()}>
              {t('papers.wholePage')}
            </button>
            {step ?? (
              <button type="button" className="ed-x" aria-label={t('papers.download')} onClick={() => onDownload?.(cur)}>
                <Download className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" className="ef-btn plain" onClick={() => onDownload?.(cur)}>
              <Download className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
              {t('papers.download')}
            </button>
            {step}
          </>
        )}
        <button type="button" className="ed-x" aria-label={t('papers.close')} onClick={close}>
          <X className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      {rail ? (
        <nav className="ed-rail" aria-label={t('papers.pages')}>
          {pages.map((f, i) => (
            <button key={i} type="button" aria-label={t('papers.page', { n: i + 1 })} aria-current={i === page ? 'true' : undefined} onClick={() => turn(i)}>
              <Preview kind={cur.kind} face={f} size={{ w: 60 }} />
              <span>{i + 1}</span>
            </button>
          ))}
        </nav>
      ) : null}
      <div ref={view} className="ed-view" role="region" tabIndex={0} aria-label={t('papers.theDocument')} onScroll={onScroll}>
        {pages.map((f, i) => (
          <Preview key={`${at}-${i}`} kind={cur.kind} face={f} size={{ w }} asTaken={raw} />
        ))}
      </div>
      <aside ref={side} className="ed-side">
        <ReaderShow.Provider value={{ show, shown }}>{cur.side}</ReaderShow.Provider>
        {taken ? (
          <button
            type="button"
            className="ef-btn plain ed-asis"
            aria-pressed={raw}
            onClick={() => {
              setRaw((r) => !r)
              setNear(0)
            }}
          >
            {raw ? t('papers.straightened') : t('papers.asTaken')}
          </button>
        ) : null}
      </aside>
    </div>,
    document.body,
  )
}

/** What was read, each tied to its place on the page. [label, value, mark id?] */
export function Facts({ facts }: { facts: [string, ReactNode, string?][] }) {
  const { show, shown } = useContext(ReaderShow)
  return (
    <ul className="ed-facts">
      {facts.map(([label, value, id], i) => (
        <li key={i}>
          {id ? (
            <button type="button" data-show={id} aria-pressed={shown === id} onClick={() => show(id)}>
              <small>{label}</small>
              <b>{value}</b>
            </button>
          ) : (
            <div className="row">
              <small>{label}</small>
              <b>{value}</b>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

export interface QuestionProps {
  title: string
  text: string
  answers: string[]
  /** "Something else": opens a field to type another answer. */
  other?: string
  field?: string
  save?: string
  onAnswer(value: string): void
}

/** One question when something was hard to read, always with a way to type another answer. */
export function Question({ title, text, answers, other, field, save, onAnswer }: QuestionProps) {
  const { t } = useTranslation('common')
  const [typing, setTyping] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (typing) input.current?.focus()
  }, [typing])
  return (
    <div className="ed-ask">
      <b>{title}</b>
      <p>{text}</p>
      <div>
        {answers.map((a) => (
          <button key={a} type="button" onClick={() => onAnswer(a)}>
            {a}
          </button>
        ))}
        {other ? (
          <button type="button" hidden={typing} onClick={() => setTyping(true)}>
            {other}
          </button>
        ) : null}
      </div>
      {other ? (
        <form
          hidden={!typing}
          onSubmit={(e) => {
            e.preventDefault()
            const x = (input.current?.value ?? '').trim()
            if (!x) return input.current?.focus()
            onAnswer(x)
          }}
        >
          <label>
            {field}
            {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the kit's one-line answer field inside the question, drawn by .ed-ask input as the design draws it */}
            <input ref={input} name="v" autoComplete="off" />
          </label>
          <button type="submit">{save ?? t('papers.save')}</button>
        </form>
      ) : null}
    </div>
  )
}

