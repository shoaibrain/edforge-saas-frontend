/** One-shot entrances drawn by the kit (kopen, rise, sheet-in, the scrim's fadein), skipped under reduced motion. */
type Entrance = 'open' | 'rise' | 'sheet' | 'fade'

const FRAMES: Record<Entrance, Keyframe[]> = {
  open: [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }],
  rise: [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
  sheet: [{ transform: 'translateY(100%)' }, { transform: 'none' }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
}

export function enter(el: HTMLElement | null, kind: Entrance): void {
  if (!el || typeof el.animate !== 'function') return
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const sheet = kind === 'sheet'
  el.animate(FRAMES[kind], {
    duration: sheet ? 320 : 220,
    easing: sheet ? 'cubic-bezier(0.32, 0.72, 0, 1)' : 'cubic-bezier(0.16, 1, 0.3, 1)',
  })
}
