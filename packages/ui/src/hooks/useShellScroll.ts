/**
 * The shell's one scroll owner (FS-5, R-45, DK-7): a port of the design kit's
 * EdShell.wireScroll. One passive listener on #main-content, one frame per
 * scroll, and in that frame:
 *
 * - the bar's scroll edge rises with the scroll (`--edge`, 0 to 1 over 28px);
 * - the bar is told when the large title is under it (`titled`);
 * - a sticky toolbar stuck right under the bar joins its glass
 *   (`data-ef-band`), and anything else opaque stuck there stops the edge
 *   from fading over it (`data-edge-flat` on the pane);
 * - the dock and the bar take the look of what is under them (`ef-look-light`
 *   / `ef-look-dark`), and frost over a marked paper (`data-surface`) or a
 *   paper of the other brightness (`ef-frost`);
 * - the dock condenses going down and opens going up, near the top, or after
 *   a second without scrolling.
 *
 * Each frame reads first and writes after, and writes only a custom property
 * and attributes that change paint, never layout. The bar, dock and large
 * title register with `useShellScrollPart`; components read the state with
 * `useShellScroll(select)` and re-render only when what they select changes.
 */
import { useEffect, useSyncExternalStore, type RefObject } from 'react'

export type ShellLook = '' | 'light' | 'dark'

export interface ShellScrollState {
  /** The large title has scrolled under the bar, so the bar carries it. */
  titled: boolean
  /** The dock is condensed. */
  condensed: boolean
  /** The dock's look over what is under it ('' = the theme's own). */
  dockLook: ShellLook
  /** The dock frosts: a marked paper, or one of the other brightness, is under part of it. */
  dockFrost: boolean
  /** The bar's look, once it carries the title. */
  barLook: ShellLook
  barFrost: boolean
}

export type ShellScrollPart = 'bar' | 'dock' | 'title'

/** The scroll edge is full this far down (phone spec §5). */
const SCROLL_EDGE_DISTANCE = 28
/** Within this distance of the top the dock is always full (§4.3). */
export const DOCK_TOP_ZONE = 24
/** A scroll step smaller than this changes nothing (§4.3). */
export const DOCK_SCROLL_STEP = 3
/**
 * The hit-testing half of a frame (the stuck band, the looks under the dock
 * and the bar: elementsFromPoint plus computed styles) runs at most this
 * often while the pane scrolls, and once more when it stops. Every other
 * frame reuses the last answer; the edge, the title and the dock's condensing
 * stay per frame. On a slow phone the probes were most of the scroll's script.
 */
export const PROBE_MS = 120

/** Stopped scrolling this long, the condensed dock comes back. */
export const DOCK_RESTORE_MS = 1000

/** The dock's next state after the pane scrolled to `scrollTop` by `dy`: full near the top or going up, condensed going down. */
export function nextDockCondensed(condensed: boolean, scrollTop: number, dy: number): boolean {
  if (scrollTop < DOCK_TOP_ZONE) return false
  if (dy > DOCK_SCROLL_STEP) return true
  if (dy < -DOCK_SCROLL_STEP) return false
  return condensed
}

const INITIAL: ShellScrollState = { titled: false, condensed: false, dockLook: '', dockFrost: false, barLook: '', barFrost: false }

interface Surface {
  L: number
  marked: boolean
}

/** The relative luminance of the paper under `el`, or the mark it carries (`data-surface="dark" | "light"`).
 *  `data-surface="paper"` is a picture measured as white paper, since it has no colour to read. */
function surfaceOf(start: Element | null): Surface {
  for (let el = start; el && el !== document.documentElement; el = el.parentElement) {
    const mark = el.getAttribute('data-surface')
    if (mark === 'dark' || mark === 'light') return { L: mark === 'dark' ? 0 : 1, marked: true }
    if (mark === 'paper') return { L: 1, marked: false }
    const bg = getComputedStyle(el).backgroundColor
    const m = bg.match(/[\d.]+(e-?\d+)?/g)
    if (!m || (m.length > 3 && +m[3] < 0.5)) continue
    const unit = bg.startsWith('color(') ? 1 : 255
    const [r, g, b] = m.slice(0, 3).map((v) => {
      const c = +v / unit
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return { L: 0.2126 * r + 0.7152 * g + 0.0722 * b, marked: false }
  }
  return { L: -1, marked: false }
}

/** What dims the page behind an open box. Its dark layer is a pseudo-element, which the colour probe can't read. */
const SCRIM = '.ef-sheet-scrim'

/** Whether the first thing with a colour among `stack` is the scrim: the page under this point is dimmed. */
function dimmed(stack: Element[]): boolean {
  for (const el of stack) {
    if (el.matches(SCRIM)) return true
    const bg = getComputedStyle(el).backgroundColor
    if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) return false
  }
  return false
}

type Look = { look: ShellLook; frost: boolean }

interface Stuck {
  el: HTMLElement
  cs: CSSStyleDeclaration
  r: DOMRect
  t: number
}

function themeOf(): string {
  const root = document.documentElement
  return root.getAttribute('data-theme') ?? (root.classList.contains('dark') ? 'dark' : 'light')
}

class ShellScrollStore {
  private state = INITIAL
  private listeners = new Set<() => void>()
  private parts: Record<ShellScrollPart, HTMLElement[]> = { bar: [], dock: [], title: [] }
  private holders = 0
  private pane: HTMLElement | null = null
  private ticking = false
  private frame = 0
  private last = 0
  private scrolledAt = Number.NEGATIVE_INFINITY
  private restore: ReturnType<typeof setTimeout> | undefined
  private band: HTMLElement | null = null
  private ground: { theme: string; colour: string } | null = null
  private probedAt = Number.NEGATIVE_INFINITY
  private settle: ReturnType<typeof setTimeout> | undefined
  private barH = -1
  private boxes: MutationObserver | null = null
  private content: ResizeObserver | null = null
  private swaps: MutationObserver | null = null
  private probed: { band: HTMLElement | null; flat: boolean; top: number; dock: Look; bar: Look; titled: boolean; theme: string } | null = null

  get = (): ShellScrollState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** When the pane last scrolled (performance.now()), for the dock's tap guard. */
  lastScrollAt = (): number => this.scrolledAt

  /** Holds the listener while anything uses it; the last release removes it. */
  retain(): () => void {
    this.holders++
    this.attach()
    return () => {
      this.holders--
      if (this.holders === 0) this.detach()
    }
  }

  register(kind: ShellScrollPart, el: HTMLElement): () => void {
    this.parts[kind].push(el)
    this.attach()
    this.schedule()
    return () => {
      this.parts[kind] = this.parts[kind].filter((p) => p !== el)
      if (kind === 'bar') el.style.removeProperty('--edge')
      this.schedule()
    }
  }

  /** A new screen: the dock starts full and everything is measured again. */
  reset(): void {
    this.last = this.pane?.scrollTop ?? 0
    this.probed = null
    this.set({ condensed: false })
    this.schedule()
  }

  /** Runs a pending frame now (tests). */
  flush(): void {
    if (!this.ticking) return
    cancelAnimationFrame(this.frame)
    this.update()
  }

  private attach() {
    const pane = typeof document === 'undefined' ? null : document.getElementById('main-content')
    if (pane === this.pane && pane?.isConnected) return
    this.detach()
    if (!pane) return
    this.pane = pane
    this.last = pane.scrollTop
    pane.addEventListener('scroll', this.onScroll, { passive: true })
    // A picture that loads into a box already its size changes what is under the glass without resizing anything.
    pane.addEventListener('load', this.settleSoon, true)
    window.addEventListener('resize', this.schedule)
    // A box that opens or closes over the page brings or takes its scrim; boxes mount at the end of the body.
    if (typeof MutationObserver !== 'undefined') {
      this.boxes = new MutationObserver(this.remeasure)
      this.boxes.observe(document.body, { childList: true })
    }
    // Rows that arrive after the first paint put something else under the dock: measure again when the page's height changes.
    if (typeof ResizeObserver !== 'undefined' && typeof MutationObserver !== 'undefined') {
      this.content = new ResizeObserver(this.settleSoon)
      this.swaps = new MutationObserver(this.watchContent)
      this.swaps.observe(pane, { childList: true })
      this.watchContent()
    }
    document.addEventListener('transitionend', this.onBoxSettled)
    this.schedule()
  }

  private detach() {
    if (!this.pane) return
    this.pane.removeEventListener('scroll', this.onScroll)
    this.pane.removeEventListener('load', this.settleSoon, true)
    window.removeEventListener('resize', this.schedule)
    document.removeEventListener('transitionend', this.onBoxSettled)
    this.boxes?.disconnect()
    this.boxes = null
    this.content?.disconnect()
    this.content = null
    this.swaps?.disconnect()
    this.swaps = null
    cancelAnimationFrame(this.frame)
    clearTimeout(this.restore)
    clearTimeout(this.settle)
    this.probed = null
    this.unband()
    this.pane.removeAttribute('data-banded')
    this.pane.removeAttribute('data-edge-flat')
    this.pane.style.removeProperty('--ef-bar-h')
    this.barH = -1
    this.pane = null
    this.ticking = false
    this.ground = null
    this.state = INITIAL
  }

  private onScroll = () => {
    this.scrolledAt = performance.now()
    clearTimeout(this.restore)
    this.restore = setTimeout(() => this.set({ condensed: false }), DOCK_RESTORE_MS)
    // One full frame once the scroll stops, so the band and the looks end exact.
    this.settleSoon()
    this.schedule()
  }

  private watchContent = () => {
    this.content?.disconnect()
    for (const el of this.pane?.children ?? []) this.content?.observe(el)
  }

  private settleSoon = () => {
    clearTimeout(this.settle)
    this.settle = setTimeout(this.remeasure, PROBE_MS)
  }

  private remeasure = () => {
    this.probedAt = Number.NEGATIVE_INFINITY
    this.schedule()
  }

  /** A sheet that has slid in covers what was measured while it was still below the screen. */
  private onBoxSettled = (e: TransitionEvent) => {
    if (e.propertyName === 'transform' && e.target instanceof Element && e.target.closest('[role="dialog"]')) this.remeasure()
  }

  private schedule = () => {
    if (this.ticking || !this.pane) return
    this.ticking = true
    this.frame = requestAnimationFrame(() => this.update())
  }

  private current(kind: ShellScrollPart): HTMLElement | null {
    const list = this.parts[kind]
    for (let i = list.length - 1; i >= 0; i--) if (list[i].isConnected) return list[i]
    return null
  }

  private set(patch: Partial<ShellScrollState>) {
    const next = { ...this.state, ...patch }
    const keys = Object.keys(patch) as (keyof ShellScrollState)[]
    if (keys.every((k) => next[k] === this.state[k])) return
    this.state = next
    for (const l of this.listeners) l()
  }

  private update() {
    this.ticking = false
    const pane = this.pane
    if (!pane?.isConnected) return
    // Reads.
    const y = pane.scrollTop
    const bar = this.current('bar')
    const dock = this.current('dock')
    const title = this.current('title') ?? pane.querySelector<HTMLElement>('h1')
    const paneRect = pane.getBoundingClientRect()
    const barRect = bar?.getBoundingClientRect()
    const bh = barRect ? barRect.bottom - paneRect.top : 0
    const titleRect = title?.getBoundingClientRect()
    const titleBottom = titleRect && titleRect.height > 0 ? titleRect.bottom - paneRect.top + y - bh : 30
    const titled = y > Math.max(16, titleBottom)
    const edge = Math.min(1, Math.max(0, y / SCROLL_EDGE_DISTANCE)).toFixed(3)
    const theme = themeOf()
    const now = performance.now()
    const p = this.probed
    const fresh = !p || p.theme !== theme || p.titled !== titled || now - this.probedAt >= PROBE_MS
    let band: HTMLElement | null, flat: boolean, top: number, dockLook: Look, barLook: Look
    if (fresh) {
      ;({ band, flat, top } = this.bands(y, pane, paneRect, bar, barRect))
      dockLook = this.lookOf(dock, theme)
      barLook = titled ? this.lookOf(bar, theme) : { look: '', frost: false }
      this.probed = { band, flat, top, dock: dockLook, bar: barLook, titled, theme }
      this.probedAt = now
    } else {
      ;({ band, flat, top, dock: dockLook, bar: barLook } = p)
      if (band && !band.isConnected) band = null
    }
    // The band's edge spans the pane exactly, measured here so no write comes before the read.
    const bandLeft = band ? Math.round(band.getBoundingClientRect().left - paneRect.left) : 0
    const paneW = pane.clientWidth
    const condensed = nextDockCondensed(this.state.condensed, y, y - this.last)
    this.last = y

    // Writes: one custom property on the bar and its band, and attributes.
    bar?.style.setProperty('--edge', edge)
    const barH = Math.max(0, Math.round(bh))
    if (barH !== this.barH) {
      this.barH = barH
      pane.style.setProperty('--ef-bar-h', `${barH}px`)
    }
    if (this.band && this.band !== band) this.unband()
    this.band = band
    if (band) {
      band.setAttribute('data-ef-band', '')
      band.toggleAttribute('data-ef-band-flat', flat)
      band.style.setProperty('--band-top', `${top}px`)
      band.style.setProperty('--band-left', `${bandLeft}px`)
      band.style.setProperty('--band-w', `${paneW}px`)
      band.style.setProperty('--edge', edge)
    }
    pane.toggleAttribute('data-banded', !!band)
    pane.toggleAttribute('data-edge-flat', !band && flat)
    this.set({ titled, condensed, dockLook: dockLook.look, dockFrost: dockLook.frost, barLook: barLook.look, barFrost: barLook.frost })
  }

  private unband() {
    if (!this.band) return
    this.band.removeAttribute('data-ef-band')
    this.band.removeAttribute('data-ef-band-flat')
    this.band.style.removeProperty('--edge')
    this.band.style.removeProperty('--band-top')
    this.band.style.removeProperty('--band-left')
    this.band.style.removeProperty('--band-w')
    this.band = null
  }

  private groundColour(pane: HTMLElement): string {
    const theme = themeOf()
    if (this.ground?.theme === theme) return this.ground.colour
    const probe = document.createElement('i')
    probe.style.cssText = 'position:absolute;width:0;height:0;background:rgb(var(--background-primary))'
    pane.appendChild(probe)
    const colour = getComputedStyle(probe).backgroundColor
    probe.remove()
    this.ground = { theme, colour }
    return colour
  }

  /** The sticky element whose top is stuck at `yv` under `x`, if any. */
  private stuckAt(pane: HTMLElement, paneTop: number, yv: number, x: number): Stuck | null {
    let el = document.elementFromPoint(x, yv) as HTMLElement | null
    for (let n = 0; el && el !== pane && n < 12; el = el.parentElement, n++) {
      const cs = getComputedStyle(el)
      if (cs.position !== 'sticky') continue
      const r = el.getBoundingClientRect()
      const t = parseFloat(cs.top)
      return Number.isNaN(t) || Math.abs(r.top - paneTop - t) > 1 ? null : { el, cs, r, t }
    }
    return null
  }

  /**
   * A sticky band stuck right under the bar (a toolbar on the page ground)
   * joins the bar: it drops its fill and carries the edge for both. Anything
   * else stuck there (a table's column heads) stops the edge from fading over it.
   */
  private bands(y: number, pane: HTMLElement, paneRect: DOMRect, bar: HTMLElement | null, barRect: DOMRect | undefined): { band: HTMLElement | null; flat: boolean; top: number } {
    const none = { band: null, flat: false, top: 0 }
    if (!bar || !barRect || y <= 0 || typeof document.elementFromPoint !== 'function') return none
    // Near the leading edge first; on a wide pane the column is centred and that point is its margin.
    let x = paneRect.left + Math.min(160, paneRect.width / 4)
    let s = this.stuckAt(pane, paneRect.top, barRect.bottom + 6, x)
    if (!s) {
      x = paneRect.left + paneRect.width / 2
      s = this.stuckAt(pane, paneRect.top, barRect.bottom + 6, x)
    }
    if (!s || s.r.top > barRect.bottom + 8) return none
    const bg = s.cs.backgroundColor
    const barZ = Number(getComputedStyle(bar).zIndex) || 5
    const onGround = bg === 'transparent' || /^rgba\(.*,\s*0\)$/.test(bg) || bg === this.groundColour(pane)
    if (s.r.width >= Math.min(paneRect.width * 0.5, 640) && (Number(s.cs.zIndex) || 0) < barZ && onGround) {
      const f = this.stuckAt(pane, paneRect.top, s.r.bottom + 4, x)
      return { band: s.el, flat: !!(f && f.r.top <= s.r.bottom + 2), top: s.t }
    }
    return { band: null, flat: true, top: 0 }
  }

  /**
   * Like iOS glass, the dock and the bar take the look of what is under them:
   * over a white paper in dark, or a near-black one in light, they turn to the
   * other look so their words stay readable (DK-7). Two of four points decide,
   * so a passing row does not flicker it. A page dimmed behind an open box counts
   * as near-black. A marked paper always decides, and
   * frosts the glass. Light and dark themes only.
   */
  private lookOf(el: HTMLElement | null, theme: string): { look: ShellLook; frost: boolean } {
    if (!el || (theme !== 'light' && theme !== 'dark') || typeof document.elementsFromPoint !== 'function') return { look: '', frost: false }
    const r = el.getBoundingClientRect()
    if (!r.width) return { look: '', frost: false }
    const yv = r.top + r.height / 2
    let light = 0
    let dark = 0
    let marked = 0
    for (const f of [0.2, 0.5, 0.8, 0.95]) {
      const stack = document.elementsFromPoint(r.left + r.width * f, yv).filter((under) => !el.contains(under))
      if (dimmed(stack)) {
        dark++
        continue
      }
      for (const under of stack) {
        const s = surfaceOf(under)
        if (s.marked) {
          marked++
          if (s.L) light++
          else dark++
        } else if (s.L > 0.6) light++
        else if (s.L >= 0 && s.L < 0.03) dark++
        break
      }
    }
    const look: ShellLook = theme === 'dark' && light >= 2 ? 'light' : theme === 'light' && dark >= 2 ? 'dark' : ''
    return { look, frost: marked > 0 || (theme === 'dark' ? light : dark) > 0 }
  }
}

/** The one scroll owner. `flush()` and `reset()` are for tests and the shell. */
export const shellScroll = new ShellScrollStore()

/** Reads the shell's scroll state; re-renders only when the selected value changes. */
export function useShellScroll<T>(select: (s: ShellScrollState) => T): T {
  useEffect(() => shellScroll.retain(), [])
  return useSyncExternalStore(shellScroll.subscribe, () => select(shellScroll.get()), () => select(INITIAL))
}

/** The shell's own hold on the listener: keeps it on every page, and starts each new screen afresh. */
export function useShellScrollOwner(screen: string): void {
  useEffect(() => shellScroll.retain(), [])
  useEffect(() => shellScroll.reset(), [screen])
}

/** Registers the bar, the dock or the large title with the scroll owner while mounted (and `enabled`). */
export function useShellScrollPart(kind: ShellScrollPart, ref: RefObject<HTMLElement | null>, enabled = true): void {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    return shellScroll.register(kind, el)
  }, [kind, ref, enabled])
}
