/**
 * The layer's dot (CL-7): identity is a 7px dot in the layer's own mark colour,
 * the same dot on the Layers button, the item tile, the quick look, month, year
 * and schedule. Hidden is a ring. Black is never an identity.
 */
import { cn } from '@edforge/ui'
import type { LayerId } from '../../lib/calendar/search'

const FILL: Record<LayerId, string> = {
  events: 'bg-[rgb(var(--text-secondary))]',
  closures: 'bg-[rgb(var(--state-neutral-mark))]',
  terms: 'bg-[rgb(var(--area-academics-mark))]',
  staff: 'bg-[rgb(var(--area-people-mark))]',
  fees: 'bg-[rgb(var(--area-finance-mark))]',
  leave: 'shadow-[inset_0_0_0_1.5px_rgb(var(--area-people-mark))]',
}

const RING = 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-tertiary))]'

export interface LayerDotProps {
  layer: LayerId
  /** The layer is hidden: a ring instead of a fill. */
  off?: boolean
  className?: string
}

export function LayerDot({ layer, off, className }: LayerDotProps) {
  return (
    <i
      aria-hidden="true"
      data-layer-dot={layer}
      data-off={off ? '' : undefined}
      className={cn('inline-block h-[7px] w-[7px] shrink-0 rounded-full', off ? RING : FILL[layer], className)}
    />
  )
}
