/**
 * "Pencil" loading mark (docs/design-system/prototypes/loading-marks.html on
 * the design branch): a teal pencil writes the EdForge mark on ruled paper,
 * flips over and rubs it out. Plain SVG on one requestAnimationFrame loop;
 * with reduced motion it shows a single still frame.
 */

import { bump, clamp, createSvg, easeInOut, lerp, MARK_PATHS, setTransform, type MarkPart } from '../auth/sign-in/svg'

export const PENCIL_LOOP_SECONDS = 4.6
const POSTER_SECONDS = 2.8
const KEYS: MarkPart[] = ['stem', 'mid', 'base']

interface Point { x: number; y: number }
interface Guide { path: SVGPathElement; length: number }

const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const easeOut = (u: number) => 1 - Math.pow(1 - u, 3)
const mix = (p: Point, q: Point, u: number): Point => ({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u) })

let uid = 0

function guide(parent: Element, d: string): Guide {
  const path = createSvg('path', { d, fill: 'none', stroke: 'none' }, parent)
  return { path, length: path.getTotalLength() }
}

function pointAt(g: Guide, u: number): Point {
  const p = g.path.getPointAtLength(clamp(u) * g.length)
  return { x: p.x, y: p.y }
}

function drawStroke(path: SVGPathElement, u: number) {
  path.style.strokeDashoffset = String(u <= 0.003 ? 1.2 : 1 - u)
}

function buildPencil(svg: SVGSVGElement): (t: number) => void {
  const id = ++uid
  const defs = createSvg('defs', {}, svg)
  const gradient = createSvg('linearGradient', { id: `lm-brand-${id}`, gradientUnits: 'userSpaceOnUse', x1: 32, y1: 158, x2: 168, y2: 34 }, defs)
  createSvg('stop', { offset: 0, 'stop-color': '#245a6e' }, gradient)
  createSvg('stop', { offset: 1, 'stop-color': '#45959a' }, gradient)

  createSvg('rect', { x: 0, y: 0, width: 240, height: 180, fill: '#fbfdff' }, svg)
  for (let y = 22; y < 180; y += 17) createSvg('line', { x1: 0, x2: 240, y1: y, y2: y, stroke: '#d4e3f4', 'stroke-width': 0.9 }, svg)
  createSvg('line', { x1: 30, x2: 30, y1: 0, y2: 180, stroke: '#f1b3b3', 'stroke-width': 1.1 }, svg)

  const g = createSvg('g', { transform: 'translate(124 78) scale(0.7) translate(-100 -96)' }, svg)
  const maskId = `lm-erase-${id}`
  const mask = createSvg('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: -100, y: -100, width: 400, height: 400 }, g)
  createSvg('rect', { x: -100, y: -100, width: 400, height: 400, fill: '#fff' }, mask)
  const zigzag = 'M' + Array.from({ length: 18 }, (_, i) => `${198 - i * 11.5} ${i % 2 ? 12 : 186}`).join(' L')
  const eraser = createSvg('path', { d: zigzag, fill: 'none', stroke: '#000', 'stroke-width': 32, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, mask)
  const eraseGuide = guide(g, zigzag)
  eraser.style.strokeDasharray = `${eraseGuide.length} ${eraseGuide.length + 20}`

  const strokes = createSvg('g', { mask: `url(#${maskId})` }, g)
  const S = {} as Record<MarkPart, SVGPathElement>
  const G = {} as Record<MarkPart, Guide>
  for (const key of KEYS) {
    const path = createSvg('path', {
      d: MARK_PATHS[key], fill: 'none', stroke: `url(#lm-brand-${id})`, 'stroke-width': 17,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1,
    }, strokes)
    path.style.strokeDasharray = '1 3'
    path.style.strokeDashoffset = '1.2'
    S[key] = path
    G[key] = guide(g, MARK_PATHS[key])
  }

  const crumbs = Array.from({ length: 12 }, (_, i) =>
    createSvg('circle', { r: 1.8 + (i % 3) * 0.8, fill: i % 2 ? '#f4a3a8' : '#a9bcc4', opacity: 0 }, g),
  )

  const pen = createSvg('g', {}, g)
  createSvg('path', { d: 'M0 0 L17 -7.5 L17 7.5 Z', fill: '#f2d2a2' }, pen)
  createSvg('path', { d: 'M0 0 L6.5 -2.9 L6.5 2.9 Z', fill: '#245a6e' }, pen)
  createSvg('rect', { x: 17, y: -7.5, width: 58, height: 15, fill: '#3f8f95' }, pen)
  createSvg('rect', { x: 17, y: -7.5, width: 58, height: 5, fill: '#6ab3b6' }, pen)
  createSvg('rect', { x: 17, y: 2.5, width: 58, height: 5, fill: '#2d7177' }, pen)
  createSvg('rect', { x: 75, y: -8, width: 10, height: 16, fill: '#d2d6dc' }, pen)
  createSvg('line', { x1: 78.5, x2: 78.5, y1: -8, y2: 8, stroke: '#a7adb6', 'stroke-width': 1 }, pen)
  createSvg('line', { x1: 81.5, x2: 81.5, y1: -8, y2: 8, stroke: '#a7adb6', 'stroke-width': 1 }, pen)
  createSvg('path', { d: 'M85 -7.5 H89 A7.5 7.5 0 0 1 89 7.5 H85 Z', fill: '#f4a3a8' }, pen)

  const OFF: Point = { x: -40, y: 225 }
  const eraseAt = (t: number) => pointAt(eraseGuide, easeInOut(seg(t, 3.05, 3.95)))

  return (t) => {
    const ps = easeInOut(seg(t, 0.3, 1.4))
    const pm = easeInOut(seg(t, 1.65, 2.05))
    const pb = easeInOut(seg(t, 2.3, 2.7))
    drawStroke(S.stem, ps)
    drawStroke(S.mid, pm)
    drawStroke(S.base, pb)
    const eu = easeInOut(seg(t, 3.05, 3.95))
    eraser.style.strokeDashoffset = String(eu <= 0 ? eraseGuide.length + 2 : eraseGuide.length * (1 - eu))

    let pos: Point
    let angle = -55
    let anchor = 0
    let lift = 0
    const wobble = 3 * Math.sin(t * 24)
    if (t < 0.3) {
      const u = easeOut(seg(t, 0, 0.3))
      pos = mix(OFF, pointAt(G.stem, 0), u)
      lift = 10 * (1 - u)
    } else if (t < 1.4) {
      pos = pointAt(G.stem, ps)
      angle += wobble
    } else if (t < 1.65) {
      const u = easeInOut(seg(t, 1.4, 1.65))
      pos = mix(pointAt(G.stem, 1), pointAt(G.mid, 0), u)
      lift = 14 * bump(u)
    } else if (t < 2.05) {
      pos = pointAt(G.mid, pm)
      angle += wobble
    } else if (t < 2.3) {
      const u = easeInOut(seg(t, 2.05, 2.3))
      pos = mix(pointAt(G.mid, 1), pointAt(G.base, 0), u)
      lift = 14 * bump(u)
    } else if (t < 2.7) {
      pos = pointAt(G.base, pb)
      angle += wobble
    } else if (t < 3.05) {
      const u = easeInOut(seg(t, 2.7, 3.05))
      pos = mix(pointAt(G.base, 1), pointAt(eraseGuide, 0), u)
      angle = lerp(-55, 125, u)
      anchor = lerp(0, 96, u)
      lift = 24 * bump(u)
    } else if (t < 3.95) {
      pos = pointAt(eraseGuide, eu)
      angle = 125 + 5 * Math.sin(t * 40)
      anchor = 96
    } else {
      const u = easeInOut(seg(t, 3.95, 4.6))
      pos = mix(pointAt(eraseGuide, 1), OFF, u)
      angle = lerp(125, 305, u)
      anchor = lerp(96, 0, u)
      lift = 22 * bump(u)
    }
    setTransform(pen, `translate(${pos.x + lift * 0.4} ${pos.y - lift}) rotate(${angle}) translate(${-anchor} 0)`)

    crumbs.forEach((crumb, i) => {
      const start = 3.12 + i * 0.07
      const u = seg(t, start, start + 0.6)
      if (t < start || u >= 1) {
        crumb.setAttribute('opacity', '0')
        return
      }
      const origin = eraseAt(start)
      const dx = (((i * 37) % 11) - 5) * 4
      crumb.setAttribute('cx', String(origin.x + dx * u))
      crumb.setAttribute('cy', String(origin.y + 12 + 80 * u * u))
      crumb.setAttribute('opacity', String(1 - u))
    })
  }
}

/** Mounts the scene into `svg` (viewBox 0 0 240 180). Returns a cleanup. */
export function mountPencil(svg: SVGSVGElement, options: { reducedMotion: boolean }): () => void {
  const update = buildPencil(svg)
  if (options.reducedMotion) {
    update(POSTER_SECONDS)
    return () => svg.replaceChildren()
  }
  let t = 0
  let last = performance.now()
  let frame = requestAnimationFrame(function tick(now) {
    const dt = Math.min(0.064, (now - last) / 1000)
    last = now
    if (!document.hidden) {
      t = (t + dt) % PENCIL_LOOP_SECONDS
      update(t)
    }
    frame = requestAnimationFrame(tick)
  })
  update(0)
  return () => {
    cancelAnimationFrame(frame)
    svg.replaceChildren()
  }
}
