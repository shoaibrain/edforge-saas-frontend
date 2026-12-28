/**
 * A line of facts (canvas `gc-facts`): "**5** credit hours · **6** periods a
 * week · …".
 *
 * `variant="summary"` is the round-4 summary line (`.sum`) a phone list opens
 * with: the lead fact in the primary ink, the rest after a "·", and an
 * optional disclosure ("Summary") that opens the band one tap away.
 */
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useKitText } from './kit-labels'

export interface FactsLineItem {
  value?: ReactNode
  label: ReactNode
}

export interface FactsLineDisclosure {
  /** The button's words; "Summary" when left out. */
  label?: string
  expanded: boolean
  onToggle: () => void
  /** The id of the region it opens. */
  controls?: string
}

export interface FactsLineProps {
  items: ReadonlyArray<FactsLineItem>
  label: string
  /** `sentence` runs the facts as one wrapping line with "·" between them (canvas `p.facts`). */
  variant?: 'facts' | 'summary' | 'sentence'
  /** Summary line only. */
  disclosure?: FactsLineDisclosure
  className?: string
}

export function FactsLine({ items, label, variant = 'facts', disclosure, className }: FactsLineProps) {
  const kit = useKitText()
  if (variant === 'summary') {
    return (
      <div className={cn('mb-2.5 mt-1.5 flex flex-wrap items-center gap-x-2 text-phone-subhead leading-5 text-[rgb(var(--text-secondary))]', className)}>
        <ul aria-label={label} className="m-0 flex min-w-0 list-none flex-wrap gap-x-1.5 p-0 tabular-nums">
          {items.map((f, i) => (
            <li key={i} className={cn(i === 0 && 'font-semibold text-[rgb(var(--text-primary))]')}>
              {i > 0 && <span aria-hidden="true">· </span>}
              {f.value !== undefined && <>{f.value} </>}
              {f.label}
            </li>
          ))}
        </ul>
        {disclosure && (
          <button
            type="button"
            aria-expanded={disclosure.expanded}
            aria-controls={disclosure.controls}
            onClick={disclosure.onToggle}
            className={cn('ml-auto inline-flex min-h-11 items-center gap-1 rounded-md font-medium text-[rgb(var(--tint))]', focusRing)}
          >
            {disclosure.label ?? kit.summary}
            <ChevronDown className={cn('h-4 w-4 transition-transform motion-reduce:transition-none', disclosure.expanded && 'rotate-180')} aria-hidden="true" />
          </button>
        )}
      </div>
    )
  }
  if (variant === 'sentence') {
    return (
      <ul aria-label={label} className={cn('m-0 list-none p-0 text-sm leading-5.5 text-[rgb(var(--text-secondary))]', className)}>
        {items.map((f, i) => (
          <li key={i} className="inline">
            {i > 0 && <span aria-hidden="true"> · </span>}
            {f.value !== undefined && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{f.value}</b>} {f.label}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul aria-label={label} className={cn('flex flex-wrap gap-x-5 gap-y-2 text-sm text-[rgb(var(--text-secondary))]', className)}>
      {items.map((f, i) => (
        <li key={i}>
          {f.value !== undefined && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{f.value}</b>} {f.label}
        </li>
      ))}
    </ul>
  )
}
