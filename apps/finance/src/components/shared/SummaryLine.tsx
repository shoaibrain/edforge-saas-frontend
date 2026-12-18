/**
 * A list page's one-line summary under its title (the golden table page's
 * optional band): plain words joined by a dot, where a part can be a tint
 * word that narrows the list. No tiles, no labels in capitals.
 */
import { Fragment } from 'react'
import { cn, focusRing } from '@edforge/ui'

export type SummaryPart = string | { label: string; pressed: boolean; onPress: () => void }

export function SummaryLine({ parts }: { parts: readonly SummaryPart[] }) {
  const shown = parts.filter((p) => (typeof p === 'string' ? p : p.label))
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {shown.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true">·</span>}
          {typeof p === 'string' ? (
            <span>{p}</span>
          ) : (
            <button type="button" aria-pressed={p.pressed} onClick={p.onPress} className={cn('rounded-md font-medium text-tint-ink hover:underline', p.pressed && 'underline', focusRing)}>
              {p.label}
            </button>
          )}
        </Fragment>
      ))}
    </span>
  )
}
