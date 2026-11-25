/** Small helpers shared by the sign-in scene and the crayon logo. */

const SVG_NS = 'http://www.w3.org/2000/svg'

export function createSvg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  if (parent) parent.appendChild(node)
  return node
}

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u
export const bump = (u: number) => Math.sin(Math.PI * clamp(u))
export const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
export const now = () => performance.now() / 1000
export const setTransform = (node: Element, value: string) => node.setAttribute('transform', value)

/** The EdForge mark, split into its three strokes (200×200 logo space). */
export const MARK_PATHS = {
  stem: 'M32 158 L85 52 Q94 34 112 34 L168 34',
  mid: 'M100 96 L168 96',
  base: 'M100 158 L168 158',
} as const

export type MarkPart = keyof typeof MARK_PATHS

/**
 * jsdom (unit tests) has no SVG geometry. Animated pieces check this and stay
 * inert instead of throwing.
 */
export function svgGeometrySupported(): boolean {
  return typeof SVGPathElement !== 'undefined' && typeof SVGPathElement.prototype.getTotalLength === 'function'
}
