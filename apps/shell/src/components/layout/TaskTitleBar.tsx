/**
 * A v2 task on a phone or a tablet in the hand (DK-16): the bar carries the
 * task's name and nothing else, 52px on the phone and 56px on the iPad,
 * clear at rest with the scroll edge rising under it. Cancel, Draft and the
 * commit live in the task kit's foot; there is no dock. The bar is in the
 * flow, so the task's first step starts under it. A page that draws its own
 * head passes no title: the phone keeps only the safe area above the page, the
 * iPad keeps the row its head sits under. A head with no way back is `flush`:
 * the iPad's row then takes 16px, the drawn empty head (kit `.ihead.empty`).
 * The design draws the name as bar text, not a heading, so the level-1 heading
 * is for screen readers and focus.
 */
import { useRef } from 'react'
import { cn, useShellScrollPart } from '@edforge/ui'

export function TaskTitleBar({ variant, title, flush = false }: { variant: 'phone' | 'tablet'; title: string | null; flush?: boolean }) {
  const bar = useRef<HTMLElement>(null)
  useShellScrollPart('bar', bar)
  const phone = variant === 'phone'
  return (
    <header
      ref={bar}
      data-task-bar={variant}
      data-task-title-bar=""
      className={cn(
        'ef-bar sticky top-0 z-30 flex flex-none items-center',
        !phone ? 'h-14' : title === null ? 'h-[var(--safe-top,0px)]' : 'h-13 pt-[var(--safe-top,0px)]',
        !phone && title === null && flush && 'pointer-events-none -mb-10',
      )}
    >
      {title !== null && (
        <>
          <h1 className="sr-only">{title}</h1>
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 truncate text-center font-semibold text-[rgb(var(--text-primary))]',
              phone ? 'px-21 text-phone-body leading-5.5' : 'px-40 text-base leading-5',
            )}
          >
            {title}
          </span>
        </>
      )}
    </header>
  )
}
