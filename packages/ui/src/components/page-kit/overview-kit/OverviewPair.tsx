/**
 * Two blocks side by side that wrap under each other when the page is narrow
 * (kit.css .pair: 22px apart, each at least 400px; a needs list takes the
 * wider share). On a phone they stack, with no wrap: a wrapping column takes
 * its widest child's unwrapped width and runs off the screen.
 */
import { Children, type ReactNode } from 'react'
import { cn } from '../../../utils'

export function OverviewPair({ children, wide, className }: { children: ReactNode; /** Index of the child that takes the wider share (a needs list). */ wide?: number; className?: string }) {
  return (
    <div className={cn('mb-5.5 flex flex-wrap items-start gap-5.5 phone:flex-col phone:flex-nowrap phone:items-stretch', className)}>
      {Children.toArray(children).map((c, i) => (
        <div key={i} className={cn('min-w-0 phone:flex-none [&>section]:mb-0', i === wide ? 'flex-[999_1_440px]' : 'flex-[1_1_400px]')}>{c}</div>
      ))}
    </div>
  )
}
