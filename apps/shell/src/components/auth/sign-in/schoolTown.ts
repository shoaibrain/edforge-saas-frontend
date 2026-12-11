/**
 * The school town: one wide toy-block drawing that runs along the bottom of
 * every signed-out page.
 *
 * Mount it on an <svg viewBox="0 0 1680 260" preserveAspectRatio="xMidYMax
 * slice">: narrow screens crop the sides, so the schoolhouse (centre x 690)
 * and the alphabet blocks stay in view. The ground line is y 236; the page
 * continues the ground below the drawing in the same colour.
 *
 * Colours come from CSS classes (sign-in.css), so light, dark and the night
 * town switch without touching the drawing.
 *
 * Imperative on purpose: one requestAnimationFrame loop writes SVG attributes
 * directly, so the page never re-renders React per frame. The loop pauses
 * while the tab is hidden and never runs with reduced motion, where the town
 * is drawn complete and still. Call destroy() on unmount.
 */

import type { TimeOfDay } from '../../../lib/greeting'
import { clamp, createSvg, lerp, now, setTransform } from './svg'

interface SchoolTownOptions {
  reducedMotion: boolean
  /** Play the arrival: the grass line draws, then the pieces drop in one at a time. */
  arrival: boolean
  /** Shift the far hills and the near town a few pixels with the pointer (desktop, fine pointer). */
  parallax: boolean
}

export interface SchoolTown {
  setTimeOfDay(timeOfDay: TimeOfDay): void
  /** Letters for the three alphabet blocks, e.g. A B C or क ख ग */
  setLetters(letters: readonly [string, string, string], devanagari: boolean): void
  /** While signing in, the school's windows light up one by one. */
  setBusy(busy: boolean): void
  destroy(): void
}

export const TOWN_VIEWBOX = '0 0 1680 260'
const GROUND = 236
const WIDTH = 1680

/** Arrival timing (seconds): grass line, then one piece every 80ms. */
const GRASS_SECONDS = 0.4
const FIRST_DROP = 0.25
const DROP_STEP = 0.08
const DROP_SECONDS = 0.42
/** Window lighting while busy: one window every 220ms. */
const WINDOW_STEP = 0.22

/** A short drop with a small settle: fall, squash a little, done. */
function dropFx(a: number, height: number): { dy: number; sy: number; op: number } {
  if (a < 0) return { dy: -height, sy: 1, op: 0 }
  const u = a / DROP_SECONDS
  if (u < 0.7) {
    const k = u / 0.7
    return { dy: -height * (1 - k * k), sy: 1, op: Math.min(1, k * 3) }
  }
  if (u < 1) return { dy: 0, sy: 1 - 0.08 * Math.sin(Math.PI * ((u - 0.7) / 0.3)), op: 1 }
  return { dy: 0, sy: 1, op: 1 }
}

interface Piece {
  g: SVGGElement
  cx: number
  /** The y the piece stands on, so it squashes from its feet */
  by: number
  order: number
}

export function mountSchoolTown(svg: SVGSVGElement, options: SchoolTownOptions): SchoolTown {
  const reduced = options.reducedMotion
  const arrival = options.arrival && !reduced
  const el = createSvg
  const startedAt = now()
  const pieces: Piece[] = []
  const cleanups: Array<() => void> = []
  const uid = Math.random().toString(36).slice(2, 8)

  const sky = el('g', {}, svg)
  const far = el('g', {}, svg)
  const near = el('g', {}, svg)
  const hillsNear = el('g', {}, near)
  const groundLayer = el('g', {}, near)
  const town = el('g', {}, near)

  // --- sky: sun (day), crescent moon and stars (night), two clouds ---
  const sun = el('g', { class: 't-day', transform: 'translate(1000 70)' }, sky)
  const rays = el('g', {}, sun)
  for (let i = 0; i < 10; i++) el('rect', { class: 't-sun', x: -3, y: -44, width: 6, height: 12, rx: 3, transform: `rotate(${i * 36})` }, rays)
  el('circle', { class: 't-sun', r: 26 }, sun)
  el('circle', { class: 't-sun-rim', r: 26, fill: 'none', 'stroke-width': 3 }, sun)

  const moonMask = `si-moon-${uid}`
  const mask = el('mask', { id: moonMask, maskUnits: 'userSpaceOnUse', x: 960, y: 30, width: 80, height: 80 }, sky)
  el('rect', { x: 960, y: 30, width: 80, height: 80, fill: '#fff' }, mask)
  el('circle', { cx: 1011, cy: 62, r: 20, fill: '#000' }, mask)
  el('circle', { class: 't-night t-moon', cx: 1000, cy: 70, r: 22, mask: `url(#${moonMask})` }, sky)
  const stars = Array.from({ length: 16 }, (_, i) => {
    const x = 60 + ((i * 263) % 1560)
    const y = 14 + ((i * 47) % 96)
    const r = i % 3 === 0 ? 4.5 : 3.2
    return el('path', {
      class: 't-night t-star',
      d: `M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z`,
    }, sky)
  })
  const clouds = [
    { x: 300, y: 54, s: 1.1, period: 75 },
    { x: 1290, y: 36, s: 0.85, period: 62 },
  ].map((c) => {
    const g = el('g', { class: 't-cloud' }, sky)
    el('circle', { cx: 0, cy: 0, r: 14 }, g)
    el('circle', { cx: 20, cy: -9, r: 18 }, g)
    el('circle', { cx: 42, cy: 0, r: 13 }, g)
    el('rect', { x: 0, y: 0, width: 42, height: 14 }, g)
    return { g, ...c }
  })

  // --- hills: far (lighter, slower parallax) and near, wider than the viewBox ---
  el('path', {
    class: 't-hill-far',
    d: 'M-60 214 C 90 168 220 170 360 200 C 470 178 560 176 640 196 C 760 160 900 166 1010 200 C 1130 172 1250 168 1360 198 C 1480 170 1600 172 1740 206 L1740 240 L-60 240 Z',
  }, far)
  el('path', {
    class: 't-hill-near',
    d: 'M-60 228 C 120 202 260 206 420 224 C 560 208 700 204 860 222 C 1020 204 1180 206 1320 224 C 1460 208 1600 208 1740 226 L1740 240 L-60 240 Z',
  }, hillsNear)
  el('rect', { class: 't-ground', x: -60, y: GROUND, width: WIDTH + 120, height: 40 }, groundLayer)
  const grassLine = el('path', { class: 't-groundline', d: `M-60 ${GROUND + 1} H${WIDTH + 60}`, fill: 'none', 'stroke-width': 3, pathLength: 1 }, groundLayer)

  const shadow = (cx: number, rx: number, extra = '') =>
    el('ellipse', { class: `t-shadow${extra}`, cx, cy: GROUND + 3, rx, ry: 4 }, groundLayer)
  function piece(cx: number, by: number, className: string, draw: (g: SVGGElement) => void) {
    const g = el('g', { class: className }, town)
    draw(g)
    pieces.push({ g, cx, by, order: pieces.length })
  }
  function tree(cx: number, scale: number) {
    const s = (v: number) => v * scale
    shadow(cx, s(26))
    piece(cx, GROUND, 'si-piece', (g) => {
      el('rect', { class: 't-trunk', x: cx - s(7), y: GROUND - s(56), width: s(14), height: s(56), rx: s(4) }, g)
      el('circle', { class: 't-leaf', cx, cy: GROUND - s(78), r: s(30) }, g)
      el('circle', { class: 't-leaf2', cx: cx - s(19), cy: GROUND - s(60), r: s(18) }, g)
      el('circle', { class: 't-leaf2', cx: cx + s(19), cy: GROUND - s(60), r: s(18) }, g)
      el('circle', { class: 't-leaf2', cx, cy: GROUND - s(84), r: s(22) }, g)
      el('circle', { cx: cx - s(8), cy: GROUND - s(92), r: s(5), fill: '#fff', opacity: 0.25 }, g)
    })
  }

  // small tree
  tree(40, 0.62)

  // violet arch with a gold cylinder on top
  shadow(160, 54)
  const archD = `M110 ${GROUND} V188 Q110 184 114 184 H206 Q210 184 210 188 V${GROUND} H184 A24 24 0 0 0 136 ${GROUND} Z`
  piece(160, GROUND, 'si-piece t-toy', (g) => {
    el('path', { d: archD, fill: '#4c2f8e', transform: 'translate(0 4)' }, g)
    el('path', { d: archD, fill: '#754fc5' }, g)
    el('rect', { x: 116, y: 188, width: 88, height: 3.5, rx: 1.75, fill: '#fff', opacity: 0.35 }, g)
  })
  piece(160, 184, 'si-piece t-toy', (g) => {
    el('rect', { x: 142, y: 133, width: 36, height: 51, rx: 5, fill: '#b9802a', transform: 'translate(0 4)' }, g)
    el('rect', { x: 142, y: 133, width: 36, height: 51, rx: 5, fill: '#ce9133' }, g)
    el('ellipse', { cx: 160, cy: 135, rx: 18, ry: 5, fill: '#e3ad57' }, g)
    el('rect', { x: 148, y: 144, width: 4, height: 34, rx: 2, fill: '#fff', opacity: 0.3 }, g)
  })

  // book stack (red / gold / blue) with the teacher's apple
  shadow(297, 50)
  piece(297, GROUND, 'si-piece t-toy', (g) => {
    for (const book of [
      { x: 251, y: 218, w: 92, face: '#486ad9', side: '#2f4bb0' },
      { x: 258, y: 200, w: 80, face: '#ce9133', side: '#a87422' },
      { x: 253, y: 182, w: 88, face: '#c2514c', side: '#93332f' },
    ]) {
      el('rect', { x: book.x, y: book.y, width: book.w, height: 18, rx: 4, fill: book.side, transform: 'translate(0 3)' }, g)
      el('rect', { x: book.x, y: book.y, width: book.w, height: 18, rx: 4, fill: book.face }, g)
      el('rect', { x: book.x + book.w - 8, y: book.y + 3, width: 5, height: 12, rx: 1.5, fill: '#fffaf0' }, g)
      el('rect', { x: book.x + 10, y: book.y + 7, width: 26, height: 4, rx: 2, fill: '#fff', opacity: 0.45 }, g)
    }
  })
  piece(297, 182, 'si-piece t-toy', (g) => {
    el('circle', { cx: 289, cy: 169, r: 12, fill: '#d9463f' }, g)
    el('circle', { cx: 305, cy: 169, r: 12, fill: '#d9463f' }, g)
    el('rect', { x: 287, y: 162, width: 20, height: 20, rx: 9, fill: '#d9463f' }, g)
    el('path', { d: 'M297 160 Q 298 152 302 148', stroke: '#6b4a35', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }, g)
    el('path', { d: 'M300 153 C 305 144 315 146 317 150 C 311 154 305 155 300 153 Z', fill: '#7cbf7e' }, g)
    el('ellipse', { cx: 287, cy: 164, rx: 3.5, ry: 5, fill: '#fff', opacity: 0.45 }, g)
  })

  // big tree
  tree(430, 1.1)

  // schoolhouse: body, two windows, arched door, roof with a real clock, bell tower, flagpole and flag
  const windows: SVGRectElement[] = []
  let clockHour: SVGLineElement | null = null
  let clockMinute: SVGLineElement | null = null
  let flag: SVGPathElement | null = null
  shadow(690, 92)
  piece(690, GROUND, 'si-piece', (g) => {
    el('rect', { class: 't-house-side', x: 610, y: 150, width: 160, height: GROUND - 150, rx: 4, transform: 'translate(0 4)' }, g)
    el('rect', { class: 't-house', x: 610, y: 150, width: 160, height: GROUND - 150, rx: 4 }, g)
    for (const x of [628, 720]) {
      windows.push(el('rect', { class: 't-window', x, y: 168, width: 32, height: 28, rx: 4 }, g))
      el('path', { class: 't-window-bar', d: `M${x + 16} 168 V196 M${x} 182 H${x + 32}`, 'stroke-width': 2, fill: 'none' }, g)
      el('rect', { class: 't-sill', x: x - 2, y: 196, width: 36, height: 4, rx: 2 }, g)
    }
    el('path', { class: 't-door', d: `M672 ${GROUND} V206 A18 18 0 0 1 708 206 V${GROUND} Z` }, g)
    el('circle', { cx: 701, cy: 222, r: 2, fill: '#f6c445' }, g)
    // roof
    el('path', { class: 't-roof-side', d: 'M598 154 L690 104 L782 154 Z', transform: 'translate(0 4)' }, g)
    el('path', { class: 't-roof', d: 'M598 154 L690 104 L782 154 Z' }, g)
    el('circle', { class: 't-clock', cx: 690, cy: 136, r: 12, 'stroke-width': 2.5 }, g)
    clockHour = el('line', { class: 't-hand', x1: 690, y1: 136, x2: 690, y2: 129, 'stroke-width': 2.4, 'stroke-linecap': 'round' }, g)
    clockMinute = el('line', { class: 't-hand', x1: 690, y1: 136, x2: 690, y2: 126, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, g)
    // bell tower
    el('rect', { class: 't-house-side', x: 676, y: 78, width: 28, height: 34, rx: 3, transform: 'translate(0 3)' }, g)
    el('rect', { class: 't-house', x: 676, y: 78, width: 28, height: 34, rx: 3 }, g)
    windows.push(el('rect', { class: 't-window', x: 683, y: 88, width: 14, height: 16, rx: 7 }, g))
    el('path', { class: 't-roof', d: 'M668 80 L690 58 L712 80 Z' }, g)
    el('line', { class: 't-pole', x1: 690, y1: 58, x2: 690, y2: 18, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, g)
    flag = el('path', { class: 't-flag' }, g)
  })

  // alphabet blocks: A (blue) and B (orange) on the ground, C (teal) stacked on top
  const letters: Array<{ text: SVGTextElement; cx: number; cy: number }> = []
  for (const cube of [
    { x: 800, y: GROUND - 46, face: '#486ad9', side: '#2f4bb0' },
    { x: 852, y: GROUND - 46, face: '#e5844d', side: '#b25c2c' },
    { x: 826, y: GROUND - 96, face: '#2f7d84', side: '#214946' },
  ]) {
    if (cube.y > 150) shadow(cube.x + 22, 26)
    piece(cube.x + 22, cube.y + 46, 'si-piece t-toy', (g) => {
      el('rect', { x: cube.x, y: cube.y, width: 44, height: 44, rx: 7, fill: cube.side, transform: 'translate(0 4)' }, g)
      el('rect', { x: cube.x, y: cube.y, width: 44, height: 44, rx: 7, fill: cube.face }, g)
      el('rect', { x: cube.x + 5, y: cube.y + 5, width: 34, height: 34, rx: 5, fill: 'none', stroke: '#fff', 'stroke-width': 2, opacity: 0.55 }, g)
      const text = el('text', {
        x: cube.x + 22, y: cube.y + 23.5, 'text-anchor': 'middle', 'dominant-baseline': 'central',
        fill: '#fff', 'font-family': 'Outfit, Inter, sans-serif', 'font-weight': 700, 'font-size': 25,
      }, g)
      letters.push({ text, cx: cube.x + 22, cy: cube.y + 22 })
    })
  }

  // tree
  tree(1180, 0.95)

  // school bus (wide screens only, see .t-bus in sign-in.css)
  shadow(1520, 84, ' t-bus')
  piece(1520, GROUND, 'si-piece t-toy t-bus', (g) => {
    el('rect', { x: 1440, y: 178, width: 160, height: 46, rx: 10, fill: '#b9802a', transform: 'translate(0 4)' }, g)
    el('rect', { x: 1440, y: 178, width: 160, height: 46, rx: 10, fill: '#e3ad57' }, g)
    el('path', { d: 'M1574 178 H1590 Q1600 178 1600 188 V206 H1574 Z', fill: '#ce9133' }, g)
    for (let i = 0; i < 4; i++) el('rect', { class: 't-window', x: 1452 + i * 28, y: 186, width: 20, height: 16, rx: 3 }, g)
    el('rect', { class: 't-window', x: 1578, y: 186, width: 16, height: 16, rx: 3 }, g)
    el('rect', { x: 1440, y: 208, width: 160, height: 4, fill: '#a87422' }, g)
    for (const cx of [1474, 1568]) {
      el('circle', { cx, cy: GROUND - 10, r: 11, fill: '#2b3330' }, g)
      el('circle', { cx, cy: GROUND - 10, r: 4, fill: '#c9d1cc' }, g)
    }
  })

  // small tree
  tree(1640, 0.6)

  // --- state ---
  let isNight = false
  let wantLetters: readonly string[] = ['A', 'B', 'C']
  let wantDevanagari = false
  let flipAt = -9
  let busySince: number | null = null
  let px = 0
  let py = 0
  let targetX = 0
  let targetY = 0

  if (options.parallax && !reduced) {
    const onMove = (e: PointerEvent) => {
      targetX = e.clientX / window.innerWidth - 0.5
      targetY = e.clientY / window.innerHeight - 0.5
    }
    const onLeave = () => { targetX = 0; targetY = 0 }
    window.addEventListener('pointermove', onMove)
    document.documentElement.addEventListener('pointerleave', onLeave)
    cleanups.push(() => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    })
  }

  function drawFlag(t: number) {
    if (!flag) return
    let top = ''
    let bottom = ''
    for (let i = 0; i <= 8; i++) {
      const x = (i / 8) * 32
      const wave = (reduced ? 1.5 : 3 * Math.sin(x / 7 - t * 5)) * (x / 32)
      top += `${i ? ' L' : 'M'}${(691 + x).toFixed(1)} ${(19 + wave).toFixed(1)}`
      bottom = ` L${(691 + x).toFixed(1)} ${(39 + wave).toFixed(1)}${bottom}`
    }
    flag.setAttribute('d', `${top}${bottom} Z`)
  }

  function render(t: number) {
    const age = t - startedAt

    // parallax: far hills up to 4px, the near town up to 8px
    px = lerp(px, targetX, 0.06)
    py = lerp(py, targetY, 0.06)
    setTransform(far, `translate(${(-8 * px).toFixed(2)} ${(-4 * py).toFixed(2)})`)
    setTransform(near, `translate(${(-16 * px).toFixed(2)} ${(-4 * py).toFixed(2)})`)

    // idle: the sun turns once per 90s, clouds drift on 60–75s loops, stars twinkle
    if (!reduced) setTransform(rays, `rotate(${((t * 4) % 360).toFixed(2)})`)
    for (const c of clouds) {
      const span = WIDTH + 240
      const x = reduced ? c.x : ((c.x + 120 + (t / c.period) * span) % span) - 120
      setTransform(c.g, `translate(${x.toFixed(1)} ${c.y}) scale(${c.s})`)
    }
    stars.forEach((s, i) => s.setAttribute('opacity', String(reduced ? 0.9 : (0.55 + 0.4 * Math.sin(t * 1.6 + i * 1.7)).toFixed(2))))
    drawFlag(t)

    const d = new Date()
    const minutes = d.getMinutes() + d.getSeconds() / 60
    const hours = (d.getHours() % 12) + minutes / 60
    if (clockHour) setTransform(clockHour, `rotate(${hours * 30} 690 136)`)
    if (clockMinute) setTransform(clockMinute, `rotate(${minutes * 6} 690 136)`)

    // arrival: grass line, then pieces one by one
    if (arrival) {
      grassLine.style.strokeDasharray = '1 1'
      grassLine.style.strokeDashoffset = String(1 - clamp(age / GRASS_SECONDS))
      for (const p of pieces) {
        const f = dropFx(age - FIRST_DROP - p.order * DROP_STEP, 180)
        setTransform(p.g, `translate(0 ${f.dy.toFixed(1)}) translate(${p.cx} ${p.by}) scale(1 ${f.sy.toFixed(3)}) translate(${-p.cx} ${-p.by})`)
        p.g.setAttribute('opacity', f.op.toFixed(2))
      }
    }

    // while signing in, the windows light up one by one
    windows.forEach((w, i) => {
      const lit = busySince !== null && (reduced || t - busySince >= i * WINDOW_STEP)
      w.classList.toggle('is-lit', lit)
    })

    // when the page language changes, the letters flip on the blocks
    const flipAge = t - flipAt
    letters.forEach((letter, i) => {
      const want = wantLetters[i] ?? ''
      if ((flipAge >= 0.18 || reduced) && letter.text.textContent !== want) {
        letter.text.textContent = want
        letter.text.setAttribute('font-family', wantDevanagari ? 'Mukta, sans-serif' : 'Outfit, Inter, sans-serif')
      }
      const squeeze = !reduced && flipAge < 0.36 ? Math.max(0.02, Math.abs(Math.cos(Math.PI * clamp(flipAge / 0.36)))) : 1
      setTransform(letter.text, `translate(${letter.cx} ${letter.cy}) scale(1 ${squeeze}) translate(${-letter.cx} ${-letter.cy})`)
    })
  }

  // The loop runs only with motion allowed, and only while the tab is visible.
  let frame = 0
  function tick() {
    render(now())
    frame = requestAnimationFrame(tick)
  }
  function start() {
    if (reduced || frame) return
    frame = requestAnimationFrame(tick)
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }
  const onVisibility = () => (document.hidden ? stop() : start())
  document.addEventListener('visibilitychange', onVisibility)
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility))

  render(now())
  if (!document.hidden) start()
  /** With reduced motion nothing loops, so each change redraws once. */
  const redraw = () => { if (reduced) render(now()) }

  return {
    setTimeOfDay(timeOfDay) {
      isNight = timeOfDay === 'night'
      svg.dataset.night = String(isNight)
    },
    setLetters(next, devanagari) {
      if (next.join('') === wantLetters.join('') && devanagari === wantDevanagari) return
      wantLetters = next
      wantDevanagari = devanagari
      flipAt = now()
      redraw()
    },
    setBusy(busy) {
      if (busy === (busySince !== null)) return
      busySince = busy ? now() : null
      redraw()
    },
    destroy() {
      stop()
      cleanups.forEach((fn) => fn())
      while (svg.firstChild) svg.removeChild(svg.firstChild)
    },
  }
}
