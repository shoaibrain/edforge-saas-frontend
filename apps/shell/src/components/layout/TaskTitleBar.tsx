/**
 * A v2 task on a phone or a tablet in the hand (DK-16): the bar carries the
 * task's name and nothing else, 52px on the phone and 56px on the iPad,
 * clear at rest with the scroll edge rising under it. Cancel, Draft and the
 * commit live in the task kit's foot; there is no dock. The bar is in the
 * flow, so the task's first step starts under it. A page that draws its own
 * head passes no title: the phone keeps only the safe area above the page, the
 * iPad keeps the row its head sits under.
 */
import { useRef } from 'react'
import { cn, useShellScrollPart } from '@edforge/ui'

export function TaskTitleBar({ variant, title }: { variant: 'phone' | 'tablet'; title: string | null }) {
  const bar = useRef<HTMLElement>(null)
  useShellScrollPart('bar', bar)
  const phone = variant === 'phone'
  return (
    <header
      ref={bar}
      data-task-bar={variant}
      data-task-title-bar=""
      className={cn('ef-bar sticky top-0 z-30 flex flex-none items-center', !phone ? 'h-14' : title === null ? 'h-[var(--safe-top,0px)]' : 'h-13 pt-[var(--safe-top,0px)]')}
    >
      {title !== null && (
        <h1
          className={cn(
            'pointer-events-none absolute inset-x-0 truncate text-center font-sans font-semibold tracking-normal [font-variation-settings:normal] text-[rgb(var(--text-primary))]',
            phone ? 'px-21 text-phone-body leading-5.5' : 'px-40 text-base leading-5',
          )}
        >
          {title}
        </h1>
      )}
    </header>
  )
}
