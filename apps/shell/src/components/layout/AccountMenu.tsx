/**
 * The account menu with a pointer (N-3): from the sidebar's foot on a
 * desktop (above it, the rail's too), or from an avatar in a top bar. The
 * body is the one account design (AccountPanel); the Language and School
 * pages open inside the menu with "‹ Account".
 */
import { useState, type ReactNode } from 'react'
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react'
import { useNavigate } from '@tanstack/react-router'
import { AccountPanel, type AccountView } from './AccountPanel'
import { cn } from '../../lib/utils'

export interface AccountMenuProps {
  /** The trigger's accessible name: "Your account, <name>". */
  label: string
  /** What the trigger draws: the sidebar's account row, or an avatar. */
  children: ReactNode
  /** Where the menu opens: above the sidebar's foot (default), or under a top-bar avatar. */
  anchor?: 'top start' | 'bottom end'
  /** The trigger's classes. */
  className?: string
  /** Touch sizes, for an iPad with a pointer. */
  touch?: boolean
  /** The trigger shows your name: its words name it, not `label` (axe label-content-name-mismatch). */
  namedByContent?: boolean
}

function Panel({ close, touch }: { close: () => void; touch: boolean }) {
  const navigate = useNavigate()
  const [view, setView] = useState<AccountView>('account')
  return (
    <AccountPanel
      surface="menu"
      touch={touch}
      view={view}
      onView={setView}
      close={close}
      go={(to) => {
        close()
        void navigate({ to })
      }}
    />
  )
}

export function AccountMenu({ label, children, anchor = 'top start', className, touch = false, namedByContent = false }: AccountMenuProps) {
  return (
    <Popover className="relative">
      {/* A row that shows your name is named by what it shows, so a spoken command finds it (WCAG 2.5.3). */}
      <PopoverButton aria-label={namedByContent ? undefined : label} aria-haspopup="dialog" className={className} data-account-trigger="">
        {children}
      </PopoverButton>
      {/* `focus`: opening from the keyboard moves focus to the menu's first row, and Tab stays inside it. */}
      <PopoverPanel
        focus
        anchor={anchor}
        role="dialog"
        aria-label={label}
        className={cn('am ef-glass z-50 max-h-(--anchor-max-height) overflow-visible [--anchor-gap:8px]', touch && 'ef-touch')}
      >
        {({ close }) => <Panel close={() => close()} touch={touch} />}
      </PopoverPanel>
    </Popover>
  )
}
