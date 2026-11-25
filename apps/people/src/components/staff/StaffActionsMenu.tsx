/**
 * The ⋮ actions menu on a staff record (the detail page header and the quick
 * look). A Headless UI menu, as in Users & Access: the items are menu items,
 * the arrow keys move between them, and Escape closes it.
 */

import { Fragment } from 'react'
import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react'
import { MoreVertical, type LucideIcon } from 'lucide-react'
import { cn, focusRing } from '@edforge/ui'

export interface StaffMenuAction {
  id: string
  label: string
  icon: LucideIcon
  onSelect: () => void
  danger?: boolean
  /** Set apart from the items above it by a rule. */
  separated?: boolean
}

const ITEM =
  'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))]'

export function StaffActionsMenu({ label, actions }: { label: string; actions: readonly StaffMenuAction[] }) {
  return (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label={label}
        title={label}
        className={cn(
          'grid h-9 w-9 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
          focusRing,
        )}
      >
        <MoreVertical className="h-5 w-5" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        className="z-50 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-elevated))] p-1.5 shadow-popover ring-1 ring-[rgb(var(--border-primary)/0.3)] [--anchor-gap:4px] focus:outline-none"
      >
        {actions.map(({ id, label: itemLabel, icon: Icon, onSelect, danger, separated }) => (
          <Fragment key={id}>
            {separated && <MenuSeparator className="my-1 h-px bg-[rgb(var(--border-secondary))]" />}
            <MenuItem>
              <button
                type="button"
                onClick={onSelect}
                className={cn(ITEM, danger ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {itemLabel}
              </button>
            </MenuItem>
          </Fragment>
        ))}
      </MenuItems>
    </Menu>
  )
}
