/** A record's group heading (kit `.f-gh h2`): the display face at 18 / 26, over its group. */
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

export function RecordHeading({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={cn('m-0 mb-2 mt-[22px] title-2 text-[rgb(var(--text-primary))]', className)}>
      {children}
    </h2>
  )
}
