/**
 * Crayon logo engine for the sign-in card.
 *
 * On mount the EdForge mark is drawn as a crayon outline that keeps a
 * hand-drawn "boil" (wobble). Each stroke is then colored in by a scribbling
 * crayon when its part of the form is complete:
 *
 *   base (purple)  ← a valid email
 *   mid  (orange)  ← a password
 *   stem (teal)    ← the form was submitted
 *
 * While signing in, doodles (star, heart, grass, sparkle) draw in a loop as
 * the loading signal; a successful sign-in fills them all and throws crayon
 * confetti; an error shakes the drawing.
 *
 * One crayon, one job at a time: jobs animate a value 0→1 (or back) and the
 * crayon follows the moving end of the line it is drawing.
 */

import { clamp, createSvg, easeInOut, lerp, MARK_PATHS, now, setTransform, type MarkPart } from './svg'

export type CrayonMode = 'idle' | 'busy' | 'done'

export interface CrayonLogo {
  setParts(parts: Record<MarkPart, boolean>): void
  setMode(mode: CrayonMode): void
  shake(): void
  destroy(): void
}

const PARTS: MarkPart[] = ['stem', 'mid', 'base']
const PART_COLOR: Record<MarkPart, string> = { stem: '#2f7d84', mid: '#e5844d', base: '#754fc5' }
const DOODLE_NAMES = ['star', 'heart', 'grass', 'sparkle'] as const
type Doodle = (typeof DOODLE_NAMES)[number]
const CONFETTI_COLORS = ['#754fc5', '#e5844d', '#ce9133', '#2f7d84', '#486ad9', '#c2514c', '#62a768']

function starPath(cx: number, cy: number, outer: number, inner: number): string {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)} `
  }
  return `${d}Z`
}

const DOODLES: Record<Doodle, { d: string; color: string }> = {
  star: { d: starPath(8, 4, 14, 6), color: '#ce9133' },
  heart: { d: 'M202 128 C 184 114 188 98 202 108 C 216 98 220 114 202 128 Z', color: '#c2514c' },
  grass: { d: 'M-2 116 l6 -9 l6 9 l6 -9 l6 9', color: '#62a768' },
  sparkle: { d: 'M184 12 l9 -9 M190 22 l12 -1 M176 6 l1 -11', color: '#e5844d' },
}

/** A scribble that zig-zags along a stroke, overshooting its round ends a little, like a child coloring in. */
function scribblePath(guide: SVGPathElement): string {
  const length = guide.getTotalLength()
  const at = (s: number) => guide.getPointAtLength(clamp(s, 0, length))
  const a0 = at(0)
  const a1 = at(1)
  const b0 = at(length - 1)
  const b1 = at(length)
  const startTangent = { x: a1.x - a0.x, y: a1.y - a0.y }
  const endTangent = { x: b1.x - b0.x, y: b1.y - b0.y }
  let seed = 11
  const random = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  const points: string[] = []
  let i = 0
  for (let s = -7; s <= length + 7; s += 2.7, i++) {
    let p: { x: number; y: number }
    let tx: number
    let ty: number
    if (s < 0) { p = { x: a0.x + startTangent.x * s, y: a0.y + startTangent.y * s }; tx = startTangent.x; ty = startTangent.y }
    else if (s > length) { p = { x: b1.x + endTangent.x * (s - length), y: b1.y + endTangent.y * (s - length) }; tx = endTangent.x; ty = endTangent.y }
    else {
      const before = at(s - 0.6)
      const after = at(s + 0.6)
      const n = Math.hypot(after.x - before.x, after.y - before.y) || 1
      p = at(s)
      tx = (after.x - before.x) / n
      ty = (after.y - before.y) / n
    }
    const overshoot = s < 0 ? -s : s > length ? s - length : 0
    const taper = Math.sqrt(Math.max(0, 1 - (overshoot / 8.2) ** 2))
    const amplitude = 6.6 * taper * (0.85 + 0.3 * random()) * (i % 2 ? 1 : -1)
    points.push(`${(p.x - ty * amplitude).toFixed(1)} ${(p.y + tx * amplitude).toFixed(1)}`)
  }
  return `M${points.join(' L')}`
}

interface Job { key: string; from: number; to: number; duration: number; startedAt: number; withCrayon: boolean }

export function mountCrayonLogo(svg: SVGSVGElement, confettiLayer: HTMLElement, options: { reducedMotion: boolean }): CrayonLogo {
  const reduced = options.reducedMotion
  const el = createSvg
  const filterId = `si-crayon-${Math.random().toString(36).slice(2, 8)}`

  // Crayon texture: a slow-changing displacement (the boil) plus paper grain.
  const defs = el('defs', {}, svg)
  const filter = el('filter', { id: filterId, x: '-25%', y: '-25%', width: '150%', height: '150%' }, defs)
  const boil = el('feTurbulence', { type: 'fractalNoise', baseFrequency: '.045', numOctaves: 2, seed: 1, result: 'wobble' }, filter)
  el('feDisplacementMap', { in: 'SourceGraphic', in2: 'wobble', scale: 4.5, xChannelSelector: 'R', yChannelSelector: 'G', result: 'drawn' }, filter)
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '1.1', numOctaves: 1, seed: 7, result: 'noise' }, filter)
  el('feColorMatrix', { in: 'noise', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 1.4', result: 'grain' }, filter)
  el('feComposite', { in: 'drawn', in2: 'grain', operator: 'in' }, filter)

  const art = el('g', { filter: `url(#${filterId})` }, svg)
  const guides: Record<string, SVGPathElement> = {}
  const guideLength: Record<string, number> = {}
  const addGuide = (key: string, d: string) => {
    const g = el('path', { d, fill: 'none', stroke: 'none' }, svg)
    guides[key] = g
    guideLength[key] = g.getTotalLength()
    return g
  }
  const drawable = (d: string, attrs: Record<string, string | number>) => {
    const p = el('path', { d, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, ...attrs }, art)
    p.style.strokeDasharray = '1 3'
    p.style.strokeDashoffset = '1.2'
    return p
  }

  const layers = {} as Record<MarkPart, { outer: SVGPathElement; inner: SVGPathElement; wash: SVGPathElement; fill: SVGPathElement }>
  for (const part of PARTS) {
    const outline = addGuide(`o_${part}`, MARK_PATHS[part])
    const scribble = scribblePath(outline)
    addGuide(`h_${part}`, scribble)
    layers[part] = {
      outer: drawable(MARK_PATHS[part], { stroke: PART_COLOR[part], 'stroke-width': 21 }),
      // The card colour shows through the outline; sign-in.css darkens it in dark mode.
      inner: drawable(MARK_PATHS[part], { class: 'si-logo-inner', stroke: '#ffffff', 'stroke-width': 10 }),
      wash: drawable(MARK_PATHS[part], { stroke: PART_COLOR[part], 'stroke-width': 11, opacity: 0.3 }),
      fill: drawable(scribble, { stroke: PART_COLOR[part], 'stroke-width': 4.2 }),
    }
  }
  const doodlePaths = {} as Record<Doodle, SVGPathElement>
  for (const name of DOODLE_NAMES) {
    addGuide(`d_${name}`, DOODLES[name].d)
    doodlePaths[name] = drawable(DOODLES[name].d, { stroke: DOODLES[name].color, 'stroke-width': 4.4 })
  }

  // The crayon: tip at the origin, wrapped body along +x.
  const crayon = el('g', { opacity: 0 }, svg)
  const crayonTip = el('path', { d: 'M0 0 L12 -6.2 L12 6.2 Z' }, crayon)
  const crayonBody = el('rect', { x: 11.5, y: -7, width: 52, height: 14, rx: 2.5 }, crayon)
  el('rect', { x: 21, y: -7, width: 32, height: 14, fill: '#fffaf0', opacity: 0.92 }, crayon)
  const band1 = el('rect', { x: 23, y: -7, width: 2.2, height: 14 }, crayon)
  const band2 = el('rect', { x: 49, y: -7, width: 2.2, height: 14 }, crayon)
  const label = el('path', { d: 'M29 0 q 3 -3 6 0 t 6 0 t 6 0', fill: 'none', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, crayon)
  el('rect', { x: 59, y: -7, width: 5, height: 14, rx: 2.5, opacity: 0.7, fill: '#1d3533' }, crayon)
  const crayonState = { x: 222, y: -30, angle: -55, opacity: 0, color: '' }
  const paintCrayon = (color: string) => {
    if (crayonState.color === color) return
    crayonState.color = color
    for (const node of [crayonTip, crayonBody, band1, band2]) node.setAttribute('fill', color)
    label.setAttribute('stroke', color)
  }

  // Animated values and the job queue.
  const values: Record<string, number> = {}
  const value = (key: string) => values[key] ?? 0
  let queue: Array<Omit<Job, 'from' | 'startedAt'>> = []
  let job: Job | null = null
  const target: Record<MarkPart, boolean> = { stem: false, mid: false, base: false }
  const enqueue = (key: string, to: number, duration: number, crayonAllowed = true) => {
    queue = queue.filter((j) => j.key !== key)
    queue.push({ key, to, duration: reduced ? 0.001 : duration, withCrayon: crayonAllowed && to > value(key) })
  }
  const colorOf = (key: string) => {
    const [kind, name] = key.split('_')
    return kind === 'd' ? DOODLES[name as Doodle].color : PART_COLOR[name as MarkPart]
  }

  let mode: CrayonMode = 'idle'
  let busyIndex = 0
  let idleSince = now()
  let shakeAt = -9
  let wiggleAt = -9
  let lastSeed = -1
  let lastTick = now()
  let confetti: Array<{ node: HTMLElement; x: number; y: number; vx: number; vy: number; r: number; vr: number; t0: number }> = []

  for (const part of PARTS) enqueue(`o_${part}`, 1, part === 'stem' ? 0.9 : 0.45)

  function burstConfetti() {
    if (reduced) return
    const host = confettiLayer.parentElement
    if (!host) return
    const hostBox = host.getBoundingClientRect()
    const logoBox = svg.getBoundingClientRect()
    const scale = hostBox.width / (host.offsetWidth || hostBox.width || 1) || 1
    const ox = (logoBox.left - hostBox.left + logoBox.width / 2) / scale
    const oy = (logoBox.top - hostBox.top + logoBox.height / 2) / scale
    confettiLayer.replaceChildren()
    confetti = Array.from({ length: 24 }, (_, i) => {
      const node = document.createElement('i')
      node.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      node.style.width = `${12 + (i % 3) * 4}px`
      confettiLayer.appendChild(node)
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const speed = 260 + Math.random() * 220
      return { node, x: ox, y: oy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: Math.random() * 360, vr: (Math.random() - 0.5) * 720, t0: now() }
    })
  }

  let frame = 0
  function tick() {
    frame = requestAnimationFrame(tick)
    const t = now()
    const dt = Math.min(0.064, t - lastTick)
    lastTick = t
    if (document.hidden) return

    if (!job && queue.length) {
      const next = queue.shift()!
      job = { ...next, from: value(next.key), startedAt: t }
    }
    if (job) {
      const u = clamp((t - job.startedAt) / job.duration)
      values[job.key] = lerp(job.from, job.to, job.key.startsWith('h_') ? u : easeInOut(u))
      if (job.withCrayon) {
        const head = guides[job.key].getPointAtLength(clamp(values[job.key]) * guideLength[job.key])
        crayonState.x = head.x
        crayonState.y = head.y
        crayonState.opacity = Math.min(1, crayonState.opacity + dt * 8)
        crayonState.angle = -55 + (job.key.startsWith('h_') ? 7 * Math.sin(t * 34) : 3 * Math.sin(t * 20))
        paintCrayon(colorOf(job.key))
      }
      if (u >= 1) { job = null; idleSince = t }
    }
    if (!job || !job.withCrayon) {
      crayonState.opacity = Math.max(0, crayonState.opacity - dt * 4)
      crayonState.x = lerp(crayonState.x, 222, 0.08)
      crayonState.y = lerp(crayonState.y, -30, 0.08)
    }

    // Never sits still: doodles loop while signing in, a sparkle twinkles when idle.
    if (!job && !queue.length && !reduced) {
      if (mode === 'busy') {
        if (DOODLE_NAMES.every((n) => value(`d_${n}`) >= 1)) DOODLE_NAMES.forEach((n) => enqueue(`d_${n}`, 0, 0.2, false))
        else {
          const name = DOODLE_NAMES[busyIndex++ % DOODLE_NAMES.length]
          if (value(`d_${name}`) < 1) enqueue(`d_${name}`, 1, 0.4)
        }
      } else if (mode === 'idle' && t - idleSince > 3.2) {
        enqueue('d_sparkle', value('d_sparkle') < 1 ? 1 : 0, 0.35)
        idleSince = t
      }
    }

    const draw = (p: SVGPathElement, v: number) => { p.style.strokeDashoffset = String(v <= 0.003 ? 1.2 : 1 - v) }
    for (const part of PARTS) {
      const o = value(`o_${part}`)
      const h = value(`h_${part}`)
      draw(layers[part].outer, o)
      draw(layers[part].inner, o)
      draw(layers[part].wash, h)
      draw(layers[part].fill, h)
    }
    for (const name of DOODLE_NAMES) draw(doodlePaths[name], value(`d_${name}`))

    setTransform(crayon, `translate(${crayonState.x} ${crayonState.y}) rotate(${crayonState.angle})`)
    crayon.setAttribute('opacity', String(reduced ? 0 : crayonState.opacity))

    const shakeAge = t - shakeAt
    const wiggleAge = t - wiggleAt
    if (!reduced && shakeAge < 0.5) setTransform(art, `translate(${7 * Math.sin(shakeAge * 40) * (1 - shakeAge / 0.5)} 0)`)
    else if (!reduced && wiggleAge >= 0 && wiggleAge < 0.7) {
      const w = wiggleAge / 0.7
      setTransform(art, `translate(0 ${-8 * Math.sin(Math.PI * w)}) rotate(${5 * Math.sin(w * Math.PI * 4) * (1 - w)} 100 166)`)
    } else art.removeAttribute('transform')

    if (!reduced) {
      const seed = Math.floor(t / 0.12)
      if (seed !== lastSeed) { lastSeed = seed; boil.setAttribute('seed', String(1 + (seed % 4))) }
    }

    for (const bit of confetti) {
      const a = t - bit.t0
      bit.node.style.transform = `translate(${bit.x + bit.vx * a}px, ${bit.y + bit.vy * a + 620 * a * a}px) rotate(${bit.r + bit.vr * a}deg)`
      bit.node.style.opacity = String(1 - clamp((a - 1) / 0.5))
    }
    if (confetti.length && t - confetti[0].t0 > 1.6) { confettiLayer.replaceChildren(); confetti = [] }
  }
  frame = requestAnimationFrame(tick)

  return {
    setParts(parts) {
      for (const part of PARTS) {
        if (target[part] === parts[part]) continue
        target[part] = parts[part]
        enqueue(`h_${part}`, parts[part] ? 1 : 0, parts[part] ? 0.75 : 0.3)
      }
    },
    setMode(next) {
      if (next === mode) return
      const previous = mode
      mode = next
      if (previous === 'busy') queue = queue.filter((j) => !j.key.startsWith('d_'))
      if (next === 'done') {
        for (const name of DOODLE_NAMES) if (value(`d_${name}`) < 1) enqueue(`d_${name}`, 1, 0.25)
        wiggleAt = now() + 0.2
        burstConfetti()
      } else if (next === 'idle' && previous !== 'idle') {
        for (const name of DOODLE_NAMES) enqueue(`d_${name}`, 0, 0.2, false)
      }
    },
    shake() {
      shakeAt = now()
    },
    destroy() {
      cancelAnimationFrame(frame)
      confettiLayer.replaceChildren()
      while (svg.firstChild) svg.removeChild(svg.firstChild)
    },
  }
}
