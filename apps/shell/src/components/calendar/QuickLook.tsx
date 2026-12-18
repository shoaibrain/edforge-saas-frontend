/**
 * The quick look (CL-5): a popover beside the item on iPad and desktop, a sheet
 * on phones with its type line above the title. The type is the layer's dot and
 * a word; facts are only what the calendar reads.
 */
import type { CSSProperties } from 'react'
import { X } from 'lucide-react'
import { cn, focusRingInset, Sheet } from '@edforge/ui'
import type { LayerId } from '../../lib/calendar/search'
import { LayerDot } from './LayerDot'

export interface QuickLookData {
  layer: LayerId
  /** "School event", "Exam", "Staff leave". */
  type: string
  title: string
  /** "Thursday 2 Poush 2083". */
  when: string
  /** "17 December · 9:30 AM". */
  whenDetail?: string
  facts?: readonly { label: string; value: string }[]
}

function TypeLine({ layer, type }: { layer: LayerId; type: string }) {
  return (
    <span className="flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">
      <LayerDot layer={layer} />
      {type}
    </span>
  )
}

function Body({ look }: { look: QuickLookData }) {
  return (
    <>
      <p className="m-0 text-base text-[rgb(var(--text-primary))]">
        {look.when}
        {look.whenDetail && <span className="block text-sm text-[rgb(var(--text-secondary))]">{look.whenDetail}</span>}
      </p>
      {look.facts && look.facts.length > 0 && (
        <dl className="m-0 mt-3 flex flex-col">
          {look.facts.map((f) => (
            <div key={f.label} className="flex justify-between gap-4 border-t border-[rgb(var(--separator))] py-2 text-sm">
              <dt className="text-[rgb(var(--text-secondary))]">{f.label}</dt>
              <dd className="m-0 text-end font-medium text-[rgb(var(--text-primary))]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

export interface QuickLookProps {
  look: QuickLookData | null
  closeLabel: string
  onClose: () => void
  /** Phone: a sheet. Otherwise a popover placed by `className` beside the item. */
  sheet?: boolean
  className?: string
  style?: CSSProperties
}

export function QuickLook({ look, closeLabel, onClose, sheet, className, style }: QuickLookProps) {
  if (sheet) {
    return (
      <Sheet
        open={!!look}
        onClose={onClose}
        closeLabel={closeLabel}
        title={
          look && (
            <>
              <TypeLine layer={look.layer} type={look.type} />
              {look.title}
            </>
          )
        }
      >
        {look && <Body look={look} />}
      </Sheet>
    )
  }
  if (!look) return null
  return (
    <div
      role="dialog"
      aria-label={look.title}
      style={style}
      className={cn('z-20 flex w-80 flex-col gap-2 rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] p-4 shadow-popover', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <TypeLine layer={look.layer} type={look.type} />
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className={cn('flex h-9 w-9 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]', focusRingInset)}
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <h2 className="m-0 text-lg font-semibold text-[rgb(var(--text-primary))]">{look.title}</h2>
      <Body look={look} />
    </div>
  )
}
