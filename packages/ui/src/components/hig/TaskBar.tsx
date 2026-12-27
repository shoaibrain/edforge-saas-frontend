/**
 * The bar of a task screen (FS-8, DK-12): take attendance, enter marks, bill
 * students, take a payment, a new record. A task has no large title and no
 * dock, so its bar carries the title from the first frame: Cancel at the
 * leading end, the task's short name in the middle, and on a phone, when the
 * task has no save bar, its one filled button at the trailing end (P-2).
 *
 * Clear like every bar (R-45): no band at rest, and the scroll edge rises as
 * the content passes under it (the shell's scroll owner sets `--edge`).
 * Cancel is a clear glass pill; its words are text-primary, never tint (DK-7).
 * The iPad bar is 56px with the title alone; the task's button stays in its
 * save bar. On a desktop a task keeps the ordinary top bar.
 */
import { useRef } from 'react'
import { X } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useShellScrollPart } from '../../hooks/useShellScroll'
import { useHigLabels } from './labels'

export interface TaskBarDone {
  /** Names the result: "Save attendance", "Check", "Add 38". */
  label: string
  onPress: () => void
  /** @default true */
  enabled?: boolean
}

export interface TaskBarProps {
  /** The task's short name: "Grade 5 A attendance". */
  title: string
  /** Leaves the task. The page asks first when there is unsaved work. */
  onCancel: () => void
  /** Overrides "Cancel". */
  cancelLabel?: string
  /** Phone only: the task's one filled button, when it has no save bar. */
  done?: TaskBarDone
  /** `phone` (52px) or `tablet` (56px). @default 'phone' */
  variant?: 'phone' | 'tablet'
  className?: string
}

const PILL = cn(
  'ef-glass-clear-control ef-press relative z-[1] inline-flex h-9 flex-none items-center gap-1 rounded-full pl-1 pr-3 after:absolute after:-inset-[5px] after:content-[""]',
  'text-base font-medium text-[rgb(var(--text-primary))]',
  focusRingInset,
)

export function TaskBar({ title, onCancel, cancelLabel, done, variant = 'phone', className }: TaskBarProps) {
  const labels = useHigLabels()
  const bar = useRef<HTMLElement>(null)
  useShellScrollPart('bar', bar)
  const phone = variant === 'phone'
  return (
    <header
      ref={bar}
      data-task-bar={variant}
      className={cn(
        // Centred while the name fits between the two ends; a long one moves over rather than be cut.
        'ef-bar sticky top-0 z-30 grid flex-none grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] items-center gap-2',
        phone ? 'h-13 pl-2 pr-3 pt-[var(--safe-top,0px)]' : 'h-14 px-6',
        // At large text (a rem-sized query, so no phone at normal text) the name takes its own row under the buttons.
        'max-[18rem]:h-auto max-[18rem]:py-2',
        className,
      )}
    >
      <button type="button" onClick={onCancel} data-task-cancel="" className={cn(PILL, 'justify-self-start')}>
        {/* The kit's ✕: the glyph in tint, the word in text-primary (DK-7). */}
        <X aria-hidden="true" className="h-6 w-6 stroke-2 text-[rgb(var(--tint))]" strokeWidth={2} />
        {cancelLabel ?? labels.cancel}
      </button>
      <h1
        className={cn(
          'pointer-events-none min-w-0 truncate text-center font-sans font-semibold tracking-normal [font-variation-settings:normal] text-[rgb(var(--text-primary))]',
          phone ? 'text-phone-body leading-5.5' : 'text-phone-body leading-5',
          'max-[18rem]:col-span-full max-[18rem]:row-start-2 max-[18rem]:line-clamp-2 max-[18rem]:whitespace-normal',
        )}
      >
        {title}
      </h1>
      {phone && done ? (
        <button
          type="button"
          onClick={done.onPress}
          disabled={done.enabled === false}
          data-task-done=""
          className={cn(
            'ef-press relative z-[1] inline-flex h-9 flex-none items-center justify-self-end rounded-full px-3.5 max-[18rem]:col-start-3 max-[18rem]:row-start-1',
            'bg-[rgb(var(--tint))] text-phone-subhead font-semibold leading-5 text-[rgb(var(--on-tint))] disabled:opacity-50',
            focusRingInset,
          )}
        >
          {done.label}
        </button>
      ) : (
        <span aria-hidden="true" className="max-[18rem]:hidden" />
      )}
    </header>
  )
}
