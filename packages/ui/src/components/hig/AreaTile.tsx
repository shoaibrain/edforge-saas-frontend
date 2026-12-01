/**
 * AreaTile — a row led by its area's coloured icon tile (#717 F0b, CL-02).
 * Area colour reaches a screen only through this tile and the chart colours;
 * everything else stays neutral.
 */
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../utils'
import type { AreaTone } from './tones'

export interface AreaTileProps {
  area: AreaTone
  icon: LucideIcon
  /** Small line above the content, e.g. "Finance". */
  label?: string
  children: ReactNode
  className?: string
}

const TILE: Record<AreaTone, string> = {
  academics: 'bg-[rgb(var(--area-academics-tile))]',
  finance: 'bg-[rgb(var(--area-finance-tile))]',
  people: 'bg-[rgb(var(--area-people-tile))]',
}

export function AreaTile({ area, icon: Icon, label, children, className }: AreaTileProps) {
  return (
    <div data-area={area} className={cn('flex min-w-0 items-center gap-3', className)}>
      <span
        aria-hidden="true"
        data-tile=""
        className={cn(
          /* allow-hardcoded-color: white icon on the saturated area tile in both themes (--on-tint turns dark in dark mode) */
          'grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-white',
          TILE[area],
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        {label && <p className="m-0 text-xs font-semibold text-[rgb(var(--text-secondary))]">{label}</p>}
        {children}
      </div>
    </div>
  )
}
