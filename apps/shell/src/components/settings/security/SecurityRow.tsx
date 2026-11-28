/**
 * A sign-in setting: a coloured tile, its name and one line, and its control
 * on the right. A labelled group, like SettingsRow, so tests and screen
 * readers find "Two-step sign-in" by name.
 */
import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { IconTile, type IconTileTone } from './IconTile'

export function SecurityRow({
  icon,
  tone,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  tone: IconTileTone
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  const titleId = useId()
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-[rgb(var(--border-secondary))] py-3.5 first:border-t-0 first:pt-1 last:pb-0"
    >
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 flex-1 basis-56">
        <b id={titleId} className="block text-sm font-semibold text-[rgb(var(--text-primary))]">
          {title}
        </b>
        {description && <span className="block text-sm text-[rgb(var(--text-secondary))]">{description}</span>}
      </span>
      {action && <span className="ml-auto flex flex-wrap items-center gap-2.5 text-sm font-semibold">{action}</span>}
    </div>
  )
}
