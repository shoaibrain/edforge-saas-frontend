/**
 * IconChip — a white icon on a crayon chip (#756 §3.3): the 30px chip of a
 * grouped-list row (Needs you, setup groups) and the 28px chip of the dock's
 * module switcher (board D6). Radius 8, a 16px icon at stroke 2.2; the 22px
 * chip (radius 7, a 13px icon) leads a link in an overview's link row. Crayons
 * stay on chips and Today cards, never on the dock, titles or buttons (D1).
 */
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../utils'
import { CRAYON_FILL, type CrayonHue } from './tones'

export interface IconChipProps {
  icon: LucideIcon
  tone: CrayonHue
  /** 30 in a list row, 28 in the dock's module switcher, 22 in an overview link. @default 30 */
  size?: 22 | 28 | 30
  className?: string
}

const SIZE = { 22: 'h-5.5 w-5.5 rounded-[7px]', 28: 'h-7 w-7', 30: 'h-7.5 w-7.5' } as const

export function IconChip({ icon: Icon, tone, size = 30, className }: IconChipProps) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={cn(
        /* allow-hardcoded-color: white icon on the saturated crayon chip in both themes, as AreaTile */
        'grid flex-none place-items-center rounded-lg text-white',
        SIZE[size],
        CRAYON_FILL[tone],
        className,
      )}
    >
      <Icon strokeWidth={2.2} className={size === 22 ? 'h-3.25 w-3.25' : 'h-4 w-4'} />
    </span>
  )
}
