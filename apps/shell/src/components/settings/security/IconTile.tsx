/**
 * A soft square of colour behind an icon. Decorative only: the words beside
 * it carry the meaning, so it is always aria-hidden.
 *
 * One colour per meaning on Sign-in & security: password blue, two-step
 * violet, devices orange, recent sign-ins gold. Status uses the state
 * tokens (success / warning / neutral). Teal stays for buttons.
 */
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type IconTileTone = 'blue' | 'violet' | 'orange' | 'gold' | 'success' | 'warning' | 'neutral'

const TONE: Record<IconTileTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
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
