/**
 * School town scene for the sign-in page.
 *
 * A toy-block town (schoolhouse with a real clock, alphabet blocks, books and
 * an apple, an arch, a tree) that drops into place with the Building Blocks
 * loader motion, then idles: clouds drift, the flag waves, the paper plane
 * from the loader set flies past, and blocks hop when hovered or tapped.
 *
 * Imperative on purpose: one requestAnimationFrame loop writes SVG attributes
 * directly, so the page never re-renders React per frame. Mount it once on an
 * <svg viewBox="0 0 640 360"> and call destroy() on unmount.
 */

import type { TimeOfDay } from '../../../lib/greeting'
import { bump, clamp, createSvg, easeInOut, lerp, now, setTransform } from './svg'

export interface SchoolTownOptions {
  reducedMotion: boolean
  /** Element whose pointer position drives the gentle parallax */
  parallaxTarget?: HTMLElement | null
}

export interface SchoolTown {
  setTimeOfDay(timeOfDay: TimeOfDay): void
  /** Letters for the three alphabet blocks, e.g. A B C or क ख ग */
  setLetters(letters: readonly [string, string, string], devanagari: boolean): void
  destroy(): void
}

interface Fx { dy: number; sx: number; sy: number }

const SUN_POSITION: Record<TimeOfDay, [number, number]> = {
  morning: [96, 120],
  afternoon: [520, 64],
  evening: [560, 150],
  night: [520, 70],
}

/** Building Blocks drop: fall with gravity, squash on landing, one small bounce. */
function dropFx(a: number, height: number, reduced: boolean): Fx & { op: number } {
  if (a < 0) return { dy: -height, sx: 1, sy: 1, op: 0 }
  if (reduced) return { dy: 0, sx: 1, sy: 1, op: 1 }
  if (a < 0.42) {
    const u = a / 0.42
    return { dy: -height * (1 - u * u), sx: 1 - 0.04 * u, sy: 1 + 0.07 * u, op: Math.min(1, u * 4) }
  }
  const b = a - 0.42
  if (b < 0.1) {
    const k = bump(b / 0.1)
    return { dy: 0, sx: 1 + 0.14 * k, sy: 1 - 0.22 * k, op: 1 }
  }
  if (b < 0.36) {
    const v = (b - 0.1) / 0.26
    return { dy: -13 * 4 * v * (1 - v), sx: 1, sy: 1, op: 1 }
  }
  return { dy: 0, sx: 1, sy: 1, op: 1 }
}

/** A happy hop: crouch, jump, land with a squash. */
function hopFx(a: number, reduced: boolean): Fx {
  if (a < 0 || a > 0.62 || reduced) return { dy: 0, sx: 1, sy: 1 }
  if (a < 0.08) {
    const k = bump(a / 0.16)
    return { dy: 0, sx: 1 + 0.1 * k, sy: 1 - 0.14 * k }
  }
  if (a < 0.48) {
    const v = (a - 0.08) / 0.4
    return { dy: -22 * 4 * v * (1 - v), sx: 0.96, sy: 1.05 }
  }
  const k = bump((a - 0.48) / 0.14)
  return { dy: 0, sx: 1 + 0.12 * k, sy: 1 - 0.16 * k }
}

interface TownObject {
  g: SVGGElement
  cx: number
  by: number
  delay: number
  hopAt: number
  hops: boolean
}

export function mountSchoolTown(svg: SVGSVGElement, options: SchoolTownOptions): SchoolTown {
  const reduced = options.reducedMotion
  const el = createSvg
  const startedAt = now()
  const objects: TownObject[] = []
  const cleanups: Array<() => void> = []

  const sky = el('g', {}, svg)
  const hills = el('g', {}, svg)
  const ground = el('g', {}, svg)
  const town = el('g', {}, svg)

  // --- sun, moon, stars, clouds ---
  const sun = el('g', {}, sky)
  const rays = el('g', {}, sun)
  for (let i = 0; i < 10; i++) el('rect', { x: -3, y: -50, width: 6, height: 13, rx: 3, fill: '#f6c445', transform: `rotate(${i * 36})` }, rays)
  el('circle', { r: 30, fill: '#f6c445' }, sun)
  el('circle', { r: 30, fill: 'none', stroke: '#eeb12f', 'stroke-width': 3 }, sun)
  const moon = el('g', { opacity: 0, transform: 'translate(520 70)' }, sky)
  el('circle', { r: 26, fill: '#fffaf0' }, moon)
  el('circle', { cx: 12, cy: -8, r: 24, fill: '#c9bdf0' }, moon)
  const stars = Array.from({ length: 14 }, (_, i) => {
    const x = 30 + ((i * 97) % 580)
    const y = 20 + ((i * 53) % 130)
    return el('path', {
      d: `M${x} ${y - 5} L${x + 1.4} ${y - 1.4} L${x + 5} ${y} L${x + 1.4} ${y + 1.4} L${x} ${y + 5} L${x - 1.4} ${y + 1.4} L${x - 5} ${y} L${x - 1.4} ${y - 1.4} Z`,
      fill: '#fffaf0',
      opacity: 0,
    }, sky)
  })
  const clouds = [
    { x: 80, y: 70, s: 1.1 },
    { x: 330, y: 40, s: 0.8 },
    { x: 520, y: 120, s: 0.9 },
  ].map((c) => {
    const g = el('g', { opacity: 0.92 }, sky)
    el('circle', { cx: 0, cy: 0, r: 13, fill: '#fff' }, g)
    el('circle', { cx: 18, cy: -8, r: 17, fill: '#fff' }, g)
    el('circle', { cx: 38, cy: 0, r: 12, fill: '#fff' }, g)
    el('rect', { x: 0, y: 0, width: 38, height: 13, fill: '#fff' }, g)
    return { g, ...c }
  })

  // --- paper plane fly-by with a dotted trail ---
  const planeD = 'M-40 150 C 110 70 210 70 290 112 C 350 146 384 92 350 74 C 314 56 314 126 396 120 C 500 112 580 56 690 70'
  const planeGuide = el('path', { d: planeD, fill: 'none', stroke: 'none' }, sky)
  const planeLength = planeGuide.getTotalLength()
  const maskId = `si-plane-${Math.random().toString(36).slice(2, 8)}`
  const mask = el('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: -100, y: -100, width: 900, height: 500 }, sky)
  const maskPath = el('path', { d: planeD, fill: 'none', stroke: '#fff', 'stroke-width': 10, 'stroke-linecap': 'round' }, mask)
  maskPath.style.strokeDasharray = `${planeLength} ${planeLength + 20}`
  maskPath.style.strokeDashoffset = String(planeLength + 2)
  const trail = el('path', { d: planeD, fill: 'none', stroke: '#243976', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 7', opacity: 0, mask: `url(#${maskId})` }, sky)
  const plane = el('g', { opacity: 0 }, sky)
  const planeBody = el('g', { transform: 'scale(1.1)' }, plane)
  const planeStroke = { stroke: '#243976', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }
  el('path', { d: 'M16 0 L-6 0 L-11 9 Z', fill: '#bccbfa', ...planeStroke }, planeBody)
  el('path', { d: 'M16 0 L-13 -10 L-6 0 Z', fill: '#fff', ...planeStroke }, planeBody)

  // --- hills and ground, drawn wider than the viewBox so wide and narrow frames never show an edge ---
  el('path', { d: 'M-700 312 C -560 280 -420 284 -300 304 C -180 284 -80 290 -20 306 L-20 330 L-700 330 Z M660 306 C 760 280 880 284 980 304 C 1100 282 1220 290 1340 310 L1340 330 L660 330 Z', fill: '#d8ecd2' }, hills)
  el('path', { d: 'M-20 318 C 60 250 150 250 240 300 C 300 270 360 262 420 290 C 500 236 600 240 670 300 L670 330 L-20 330 Z', fill: '#d8ecd2' }, hills)
  el('path', { d: 'M-20 318 C 90 284 170 290 260 312 C 380 288 520 284 670 314 L670 330 L-20 330 Z', fill: '#c7e3bf' }, hills)
  el('rect', { x: -700, y: 318, width: 2040, height: 400, fill: '#b9dcae' }, ground)
  el('rect', { x: -700, y: 318, width: 2040, height: 3, fill: '#a6d09a' }, ground)

  // --- toy blocks ---
  function block(spec: { cx: number; by: number; delay: number; hops?: boolean }, draw: (g: SVGGElement) => void) {
    const g = el('g', spec.hops ? { class: 'si-hop' } : {}, town)
    draw(g)
    const obj: TownObject = { g, cx: spec.cx, by: spec.by, delay: spec.delay, hopAt: -9, hops: Boolean(spec.hops) }
    if (obj.hops) {
      const hop = () => { if (now() - obj.hopAt > 0.65) obj.hopAt = now() }
      g.addEventListener('pointerenter', hop)
      g.addEventListener('click', hop)
      cleanups.push(() => { g.removeEventListener('pointerenter', hop); g.removeEventListener('click', hop) })
    }
    objects.push(obj)
  }
  const side = (g: SVGGElement, d: string, fill: string) => el('path', { d, fill, transform: 'translate(0 5)' }, g)
  const shadow = (cx: number, rx: number) => el('ellipse', { cx, cy: 322, rx, ry: 4.5, fill: '#2d5a3c', opacity: 0.14 }, ground)

  // arch + cylinder
  shadow(76, 52)
  const archD = 'M28 318 V266 Q28 262 32 262 H120 Q124 262 124 266 V318 H100 A24 24 0 0 0 52 318 Z'
  block({ cx: 76, by: 318, delay: 0.05 }, (g) => {
    side(g, archD, '#4c2f8e')
    el('path', { d: archD, fill: '#754fc5' }, g)
    el('rect', { x: 34, y: 266, width: 84, height: 3.5, rx: 1.75, fill: '#fff', opacity: 0.35 }, g)
  })
  block({ cx: 76, by: 262, delay: 0.55, hops: true }, (g) => {
    el('rect', { x: 58, y: 211, width: 36, height: 51, rx: 5, fill: '#b9802a', transform: 'translate(0 5)' }, g)
    el('rect', { x: 58, y: 211, width: 36, height: 51, rx: 5, fill: '#ce9133' }, g)
    el('ellipse', { cx: 76, cy: 213, rx: 18, ry: 5, fill: '#e3ad57' }, g)
    el('rect', { x: 64, y: 222, width: 4, height: 34, rx: 2, fill: '#fff', opacity: 0.3 }, g)
  })

  // schoolhouse: body, roof with a clock that shows the real time, bell tower with a flag
  shadow(230, 82)
  block({ cx: 230, by: 318, delay: 0.2 }, (g) => {
    el('rect', { x: 160, y: 238, width: 140, height: 80, rx: 4, fill: '#d98a5a', transform: 'translate(0 5)' }, g)
    el('rect', { x: 160, y: 238, width: 140, height: 80, rx: 4, fill: '#f6c7a4' }, g)
    for (const x of [176, 256]) {
      el('rect', { x, y: 254, width: 28, height: 24, rx: 4, fill: '#dbe5fd' }, g)
      el('path', { d: `M${x + 14} 254 V278 M${x} 266 H${x + 28}`, stroke: '#486ad9', 'stroke-width': 2, fill: 'none' }, g)
      el('rect', { x: x - 2, y: 278, width: 32, height: 4, rx: 2, fill: '#e5844d' }, g)
    }
    el('path', { d: 'M213 318 V290 A17 17 0 0 1 247 290 V318 Z', fill: '#804224' }, g)
    el('circle', { cx: 241, cy: 304, r: 2, fill: '#f6c445' }, g)
  })
  let clockHour: SVGLineElement | null = null
  let clockMinute: SVGLineElement | null = null
  block({ cx: 230, by: 240, delay: 0.7 }, (g) => {
    el('path', { d: 'M150 242 L230 192 L310 242 Z', fill: '#9e3a35', transform: 'translate(0 5)' }, g)
    el('path', { d: 'M150 242 L230 192 L310 242 Z', fill: '#c2514c' }, g)
    el('circle', { cx: 230, cy: 224, r: 12, fill: '#fff', stroke: '#804224', 'stroke-width': 2.5 }, g)
    clockHour = el('line', { x1: 230, y1: 224, x2: 230, y2: 217, stroke: '#804224', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, g)
    clockMinute = el('line', { x1: 230, y1: 224, x2: 230, y2: 214, stroke: '#804224', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, g)
  })
  let flag: SVGPathElement | null = null
  block({ cx: 230, by: 200, delay: 1.0 }, (g) => {
    el('rect', { x: 216, y: 168, width: 28, height: 32, rx: 3, fill: '#d98a5a', transform: 'translate(0 4)' }, g)
    el('rect', { x: 216, y: 168, width: 28, height: 32, rx: 3, fill: '#f6c7a4' }, g)
    el('path', { d: 'M222 200 V186 A8 8 0 0 1 238 186 V200 Z', fill: '#804224', opacity: 0.85 }, g)
    el('path', { d: 'M226 188 Q230 180 234 188 Z', fill: '#f6c445' }, g)
    el('path', { d: 'M208 170 L230 150 L252 170 Z', fill: '#c2514c' }, g)
    el('line', { x1: 230, y1: 150, x2: 230, y2: 112, stroke: '#745420', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, g)
    flag = el('path', { fill: '#45959a' }, g)
  })

  // alphabet blocks
  const letters: Array<{ text: SVGTextElement; cx: number; cy: number }> = []
  const cubes = [
    { x: 330, y: 274, face: '#486ad9', side: '#2f4bb0', delay: 0.35 },
    { x: 380, y: 274, face: '#e5844d', side: '#b25c2c', delay: 0.5 },
    { x: 355, y: 230, face: '#35746e', side: '#214946', delay: 0.85 },
  ]
  for (const cube of cubes) {
    shadow(cube.x + 22, 26)
    block({ cx: cube.x + 22, by: cube.y + 44, delay: cube.delay, hops: true }, (g) => {
      el('rect', { x: cube.x, y: cube.y, width: 44, height: 44, rx: 7, fill: cube.side, transform: 'translate(0 5)' }, g)
      el('rect', { x: cube.x, y: cube.y, width: 44, height: 44, rx: 7, fill: cube.face }, g)
      el('rect', { x: cube.x + 5, y: cube.y + 5, width: 34, height: 34, rx: 5, fill: 'none', stroke: '#fff', 'stroke-width': 2, opacity: 0.55 }, g)
      const text = el('text', {
        x: cube.x + 22, y: cube.y + 23.5, 'text-anchor': 'middle', 'dominant-baseline': 'central',
        fill: '#fff', 'font-family': 'Outfit, Inter, sans-serif', 'font-weight': 700, 'font-size': 25,
      }, g)
      letters.push({ text, cx: cube.x + 22, cy: cube.y + 22 })
    })
  }

  // books with the teacher's apple
  shadow(514, 48)
  for (const book of [
    { x: 470, y: 300, w: 88, face: '#486ad9', side: '#2f4bb0', delay: 0.3 },
    { x: 476, y: 282, w: 78, face: '#ce9133', side: '#a87422', delay: 0.62 },
    { x: 472, y: 264, w: 84, face: '#c2514c', side: '#93332f', delay: 0.92 },
  ]) {
    block({ cx: book.x + book.w / 2, by: book.y + 18, delay: book.delay }, (g) => {
      el('rect', { x: book.x, y: book.y, width: book.w, height: 18, rx: 4, fill: book.side, transform: 'translate(0 3)' }, g)
      el('rect', { x: book.x, y: book.y, width: book.w, height: 18, rx: 4, fill: book.face }, g)
      el('rect', { x: book.x + book.w - 8, y: book.y + 3, width: 5, height: 12, rx: 1.5, fill: '#fffaf0' }, g)
      el('rect', { x: book.x + 10, y: book.y + 7, width: 26, height: 4, rx: 2, fill: '#fff', opacity: 0.45 }, g)
    })
  }
  block({ cx: 514, by: 264, delay: 1.25, hops: true }, (g) => {
    el('circle', { cx: 506, cy: 251, r: 12, fill: '#d9463f' }, g)
    el('circle', { cx: 522, cy: 251, r: 12, fill: '#d9463f' }, g)
    el('rect', { x: 504, y: 244, width: 20, height: 20, rx: 9, fill: '#d9463f' }, g)
    el('path', { d: 'M514 242 Q 515 234 519 230', stroke: '#6b4a35', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }, g)
    el('path', { d: 'M517 235 C 522 226 532 228 534 232 C 528 236 522 237 517 235 Z', fill: '#7cbf7e' }, g)
    el('ellipse', { cx: 504, cy: 246, rx: 3.5, ry: 5, fill: '#fff', opacity: 0.45 }, g)
  })

  // toy tree
  shadow(604, 30)
  block({ cx: 604, by: 318, delay: 0.45, hops: true }, (g) => {
    el('rect', { x: 597, y: 266, width: 14, height: 52, rx: 4, fill: '#a0693a' }, g)
    el('circle', { cx: 604, cy: 246, r: 28, fill: '#62a768' }, g)
    el('circle', { cx: 586, cy: 262, r: 17, fill: '#7cbf7e' }, g)
    el('circle', { cx: 622, cy: 262, r: 17, fill: '#7cbf7e' }, g)
    el('circle', { cx: 604, cy: 240, r: 22, fill: '#7cbf7e' }, g)
    el('circle', { cx: 596, cy: 232, r: 5, fill: '#fff', opacity: 0.3 }, g)
  })

  // --- state ---
  let sunX = SUN_POSITION.morning[0]
  let sunY = SUN_POSITION.morning[1]
  let isNight = false
  let flipAt = -9
  let wantLetters: readonly string[] = ['A', 'B', 'C']
  let wantDevanagari = false
  let nextHop = 2.4
  let px = 0
  let py = 0
  let targetX = 0
  let targetY = 0

  const parallaxTarget = options.parallaxTarget
  if (parallaxTarget && !reduced) {
    const onMove = (e: PointerEvent) => {
      const r = parallaxTarget.getBoundingClientRect()
      targetX = (e.clientX - r.left) / r.width - 0.5
      targetY = (e.clientY - r.top) / r.height - 0.5
    }
    const onLeave = () => { targetX = 0; targetY = 0 }
    parallaxTarget.addEventListener('pointermove', onMove)
    parallaxTarget.addEventListener('pointerleave', onLeave)
    cleanups.push(() => {
      parallaxTarget.removeEventListener('pointermove', onMove)
      parallaxTarget.removeEventListener('pointerleave', onLeave)
    })
  }

  let frame = 0
  function tick() {
    frame = requestAnimationFrame(tick)
    if (document.hidden) return
    const t = now()
    const age = t - startedAt

    px = lerp(px, targetX, 0.06)
    py = lerp(py, targetY, 0.06)
    setTransform(sky, `translate(${-14 * px} ${-8 * py})`)
    setTransform(hills, `translate(${-7 * px} ${-3 * py})`)

    setTransform(sun, `translate(${sunX} ${sunY + (reduced ? 0 : 2 * Math.sin(t * 1.3))})`)
    if (!reduced) setTransform(rays, `rotate(${t * 12})`)
    stars.forEach((s, i) => s.setAttribute('opacity', String(isNight ? (reduced ? 0.9 : 0.45 + 0.45 * Math.sin(t * 2 + i)) : 0)))
    for (const c of clouds) {
      const x = reduced ? c.x : ((c.x + 360 + t * 9) % 1400) - 360
      setTransform(c.g, `translate(${x} ${c.y}) scale(${c.s})`)
    }

    if (!reduced) {
      const phase = (t % 16) / 5.5
      if (phase <= 1) {
        const u = easeInOut(phase) * 0.6 + phase * 0.4
        const a = planeGuide.getPointAtLength(u * planeLength)
        const b = planeGuide.getPointAtLength(Math.min(planeLength, u * planeLength + 1))
        setTransform(plane, `translate(${a.x} ${a.y}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`)
        plane.setAttribute('opacity', '1')
        maskPath.style.strokeDashoffset = String(planeLength * (1 - u))
        trail.setAttribute('opacity', '0.35')
      } else {
        plane.setAttribute('opacity', '0')
        trail.setAttribute('opacity', String(0.35 * (1 - clamp((phase - 1) / 0.5))))
      }
    }

    if (flag) {
      let top = ''
      let bottom = ''
      for (let i = 0; i <= 8; i++) {
        const x = (i / 8) * 32
        const wave = (reduced ? 1.5 : 3.2 * Math.sin(x / 7 - t * 6)) * (x / 32)
        top += `${i ? ' L' : 'M'}${(231 + x).toFixed(1)} ${(113 + wave).toFixed(1)}`
        bottom = ` L${(231 + x).toFixed(1)} ${(135 + wave).toFixed(1)}${bottom}`
      }
      flag.setAttribute('d', `${top}${bottom} Z`)
    }

    const d = new Date()
    const minutes = d.getMinutes() + d.getSeconds() / 60
    const hours = (d.getHours() % 12) + minutes / 60
    if (clockHour) setTransform(clockHour, `rotate(${hours * 30} 230 224)`)
    if (clockMinute) setTransform(clockMinute, `rotate(${minutes * 6} 230 224)`)

    if (!reduced && age > nextHop) {
      const hoppers = objects.filter((o) => o.hops)
      hoppers[Math.floor(Math.random() * hoppers.length)].hopAt = t
      nextHop = age + 2.2 + Math.random() * 2
    }
    for (const o of objects) {
      const f = dropFx(age - o.delay, 380, reduced)
      const h = hopFx(t - o.hopAt, reduced)
      const sx = f.sx * h.sx
      const sy = f.sy * h.sy
      setTransform(o.g, `translate(0 ${f.dy + h.dy}) translate(${o.cx} ${o.by}) scale(${sx} ${sy}) translate(${-o.cx} ${-o.by})`)
      o.g.setAttribute('opacity', String(f.op))
    }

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
  frame = requestAnimationFrame(tick)

  return {
    setTimeOfDay(timeOfDay) {
      ;[sunX, sunY] = SUN_POSITION[timeOfDay]
      isNight = timeOfDay === 'night'
      sun.setAttribute('opacity', isNight ? '0' : '1')
      moon.setAttribute('opacity', isNight ? '1' : '0')
    },
    setLetters(next, devanagari) {
      if (next.join('') === wantLetters.join('')) return
      wantLetters = next
      wantDevanagari = devanagari
      flipAt = now()
    },
    destroy() {
      cancelAnimationFrame(frame)
      cleanups.forEach((fn) => fn())
      while (svg.firstChild) svg.removeChild(svg.firstChild)
    },
  }
}
