import type { ReactNode } from 'react'
import { cn } from '../../utils'
import { ImportSteps } from './ImportSteps'
import type { ImportStep } from './steps'

export interface ImportStepFrameProps {
  steps?: readonly ImportStep[]
  current: string | null
  children: ReactNode
  /** Beside the body on iPad and desktop once added (L-6): `AddOutcome`. */
  aside?: ReactNode
  /** Under the body: `ImportCommitNote`. */
  footer?: ReactNode
  className?: string
}

/** The step header over the step's body; the page owns the title, header action and bars. */
export function ImportStepFrame({ steps, current, children, aside, footer, className }: ImportStepFrameProps) {
  return (
    <div className={cn('flex flex-col', className)}>
      <ImportSteps steps={steps} current={current} className="mb-6" />
      {aside ? (
        <div className="grid items-start gap-8 md:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] max-md:flex max-md:flex-col">
          <div>{children}</div>
          {aside}
        </div>
      ) : (
        <div className="flex flex-col gap-5">{children}</div>
      )}
      {footer && <div className="mx-1 mt-4">{footer}</div>}
    </div>
  )
}
