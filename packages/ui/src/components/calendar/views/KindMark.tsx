import { Link } from 'lucide-react'
import { cn } from '../../../utils'
import { glyphOf, type KindRegistry, type LayerId } from '../engine'
import { HATCH, LAYER_VALUES } from './layer-style'

interface KindProps {
  kind: string
  kinds: KindRegistry
  className?: string
}

const layerFor = (kinds: KindRegistry, kind: string): LayerId => kinds.layerOf(kind) ?? 'events'

/** The kind's glyph inked in its layer's colour (CL-8). */
export function KindMark({ kind, kinds, className }: KindProps) {
  const { glyph: Glyph } = glyphOf(kinds, kind)
  return (
    <span aria-hidden="true" className={cn('inline-grid h-3.5 w-3.5 flex-none place-items-center align-[-2px] text-[var(--lyb)]', LAYER_VALUES[layerFor(kinds, kind)], className)}>
      <Glyph className="h-3.25 w-3.25" strokeWidth={2.25} />
    </span>
  )
}

/** The kind's glyph on its layer's fill: 28px in a row, 36px at the head of a quick look. */
export function KindTile({ kind, kinds, large, className }: KindProps & { large?: boolean }) {
  const layer = layerFor(kinds, kind)
  const { glyph: Glyph } = glyphOf(kinds, kind)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid flex-none place-items-center text-[var(--lyb)]',
        large ? 'h-9 w-9 rounded-[10px]' : 'h-7 w-7 rounded-lg',
        LAYER_VALUES[layer],
        layer === 'leave' ? HATCH : 'bg-[var(--lyf)]',
        layer === 'events' && 'shadow-[inset_0_0_0_0.5px_color-mix(in_srgb,rgb(var(--text-primary))_18%,transparent)]',
        className,
      )}
    >
      <Glyph className={large ? 'h-5 w-5' : 'h-4.5 w-4.5'} strokeWidth={1.75} />
    </span>
  )
}

/** Beside anything only the organization can change (D-20). */
export function OrganizationMark({ words, className }: { words: string; className?: string }) {
  return (
    <span title={words} className={cn('-ml-0.5 mr-1 inline-flex align-[-1px] text-text-secondary', className)}>
      <Link aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
      <span className="sr-only">, {words}</span>
    </span>
  )
}
