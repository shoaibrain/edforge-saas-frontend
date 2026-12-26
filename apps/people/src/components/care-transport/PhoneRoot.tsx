import type { ReactNode } from 'react'
import { MobilePageFrame, useIsPhone } from '@edforge/ui'

/** On a phone the shell draws the title with the school above it; the page draws no heading of its own. */
export function PhoneRoot({ title, children }: { title: string; children: ReactNode }) {
  if (!useIsPhone()) return <>{children}</>
  return (
    <MobilePageFrame chrome="root" title={title} className="bg-transparent">
      <div className="-mx-4 -mt-3">{children}</div>
    </MobilePageFrame>
  )
}
