/**
 * A soft square behind an icon. Decorative only: the words beside it carry the
 * meaning, so it is always aria-hidden. Neutral by default (#711 HIG Color);
 * colour appears only for status (success / warning).
 */
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type IconTileTone = 'success' | 'warning' | 'neutral'

const TONE: Record<IconTileTone, string> = {
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  warning: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

const SIZE = {
  md: { box: 'h-9 w-9 rounded-xl', icon: 'h-4.5 w-4.5' },
  lg: { box: 'h-16 w-16 rounded-2xl', icon: 'h-8 w-8' },
} as const

export function IconTile({ icon: Icon, tone, size = 'md', className }: { icon: LucideIcon; tone: IconTileTone; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden="true" data-tone={tone} className={cn('grid flex-none place-items-center', SIZE[size].box, TONE[tone], className)}>
      <Icon className={SIZE[size].icon} />
    </span>
  )
}
