/**
 * SetupRow: the tertiary "… are set up in Finance › Setup" row at the foot of a
 * module overview (#756 §6.2, §6.4; boards A1, F1, E1). Configuration is not
 * navigation (§2.7), so the row opens the account sheet, where setup lives,
 * rather than a settings page: callers pass `openAccountSheet`.
 *
 * Anatomy from the boards: min 56 high, padding 0 14, radius 16, the
 * tertiary fill, a 20px sliders icon and 14px text in the secondary ink, and
 * a 16px chevron in the tertiary ink.
 */
import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { cn, focusRing } from '../../utils'

export interface SetupRowProps {
  /** One sentence: "Fee structures and discount rules are set up in Finance › Setup". */
  label: string
  /** Opens the account sheet (`openAccountSheet` from `@edforge/config/account-sheet`). */
  onPress: () => void
  className?: string
}

export function SetupRow({ label, onPress, className }: SetupRowProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-haspopup="dialog"
      className={cn(
        'box-border flex min-h-14 w-full items-center gap-3 rounded-2xl border-0 bg-[rgb(var(--background-tertiary))] px-3.5 py-2 text-left font-[inherit]',
        'active:bg-[rgb(var(--border-primary)/0.15)]',
        focusRing,
        className,
      )}
    >
      <SlidersHorizontal aria-hidden="true" strokeWidth={2} className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" />
      <span className="flex-1 text-sm leading-[1.35] text-[rgb(var(--text-secondary))]">{label}</span>
      <ChevronRight aria-hidden="true" strokeWidth={2} className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
    </button>
  )
}
