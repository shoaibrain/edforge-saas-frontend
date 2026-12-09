/**
 * A list page's header actions (P-2 / P-4 tablet rule, S7-03): from 1024 px
 * the secondary actions sit as buttons beside the primary; from 768 to
 * 1023 px they move behind one **More** pill, so the primary keeps its place
 * on the title line. `overflow` items live in the ⋯ menu at every width (on a
 * tablet they join More, and on desktop the ⋯ follows the primary). Every target is 44 px below 1024 px.
 *
 * The desktop page keeps its own buttons: a secondary action may pass the
 * exact node it renders today (`node`), and only its words, icon and handler
 * go into the tablet menu.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'
import { BandAction, type BandActionTone } from './BandAction'
import { MoreMenu, type MoreMenuItem } from './MoreMenu'
import { useKitText } from './kit-labels'

export interface PageAction {
  label: string
  icon?: ReactNode
  onSelect?: () => void
  href?: string
  disabled?: boolean
  /** Why it is disabled, written under the item in the tablet menu. */
  disabledReason?: string
  /** The desktop button, when the page already draws one; otherwise a `BandAction` in `tone`. */
  node?: ReactNode
  /** @default 'neutral' */
  tone?: BandActionTone
}

export interface PageActionsProps {
  /** Beside the primary from 1024 px; behind More from 768 to 1023 px. */
  secondary?: readonly PageAction[]
  /** In the ⋯ menu at every width; on a tablet they follow the secondary actions in More. */
  overflow?: readonly MoreMenuItem[]
  /** The ⋯ menu's name on desktop. Defaults to "More". */
  overflowLabel?: string
  /** The page's main action, always shown. */
  primary?: ReactNode
  /** Names the actions as a group for screen readers, e.g. "Actions". */
  label?: string
  className?: string
}

const menuItem = ({ label, icon, onSelect, href, disabled, disabledReason }: PageAction): MoreMenuItem => ({ label, icon, onSelect, href, disabled, disabledReason })

export function PageActions({ secondary = [], overflow = [], overflowLabel, primary, label, className }: PageActionsProps) {
  const { more } = useKitText()
  const tablet = [...secondary.map(menuItem), ...overflow]
  if (tablet.length === 0 && !primary) return null
  return (
    <div className={cn('flex shrink-0 items-center gap-2', className)} data-page-actions="" role={label ? 'group' : undefined} aria-label={label}>
      {secondary.length > 0 && (
        <div className="hidden items-center gap-2 lg:flex" data-actions="desktop">
          {secondary.map((a) =>
            a.node ? (
              <span key={a.label} className="contents">{a.node}</span>
            ) : (
              <BandAction key={a.label} tone={a.tone ?? 'neutral'} icon={a.icon} href={a.href} onClick={a.onSelect} disabled={a.disabled}>
                {a.label}
              </BandAction>
            ),
          )}
        </div>
      )}
      {tablet.length > 0 && (
        <div className="flex lg:hidden" data-actions="tablet">
          <MoreMenu label={more} text={more} items={tablet} />
        </div>
      )}
      {primary}
      {overflow.length > 0 && (
        <div className="hidden lg:flex" data-actions="overflow">
          <MoreMenu label={overflowLabel ?? more} items={overflow} />
        </div>
      )}
    </div>
  )
}
