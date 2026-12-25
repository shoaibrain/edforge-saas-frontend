/** The foot of a panel on the Leave page: what the button will do, or that it failed, over the button. */
import type { ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import { FootError, cn, useQueueDevice } from '@edforge/ui'

export function PanelFoot({ sum, failed, offline, children }: {
  /** What will happen; bold words with <b>. */
  sum: ReactNode
  /** The save that failed, in place of `sum`. */
  failed?: { what: string; rest: string }
  offline?: string
  /** The buttons. */
  children?: ReactNode
}) {
  const phone = useQueueDevice() === 'phone'
  return (
    <div className={cn('flex flex-col gap-2.5', !phone && 'border-t-[.5px] border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-5 pt-3 pb-4')}>
      {failed && !offline ? (
        <FootError {...failed} />
      ) : (
        <p aria-live="polite" className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))] [&_b]:font-semibold [&_b]:text-[rgb(var(--text-primary))]">
          {offline && (
            <span className="flex items-center gap-1.5 text-phone-footnote leading-4.5">
              <WifiOff aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
              {offline}
            </span>
          )}
          <span data-clarity-mask="true">{sum}</span>
        </p>
      )}
      {children}
    </div>
  )
}
