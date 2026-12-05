/**
 * Brings the next mark field to the middle of the screen. People who ask for
 * reduced motion get the jump without the glide (#767).
 */
export function scrollToField(el: HTMLElement | null | undefined): void {
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
}
