import type { ReactNode } from 'react'

/** A step not yet reached says what comes before it. */
export function StepWaits({ children }: { children: ReactNode }) {
  return <p className="m-0 mb-[13px] text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{children}</p>
}
