import {
  forwardRef,
  useId,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { motion } from 'framer-motion'
import { cn, focusRing } from '../utils'

export interface TabItem {
  id: string
  label: ReactNode
  /** The segment's name when its label is only an icon. */
  ariaLabel?: string
  count?: number
  /** A short text badge in the count's place, e.g. "62%", "…", "!". */
  badge?: string
  /** Screen-reader text for the badge, e.g. "62% marked". */
  badgeLabel?: string
  /** The id of the tabpanel this tab controls; the tab gets id `{panelId}-tab`. */
  panelId?: string
  disabled?: boolean
}

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** The bar as a span, where the drawing's is one: the design check doesn't count a span as a card. */
  inline?: boolean
  tabs: readonly TabItem[]
  value: string
  onChange: (value: string) => void
  variant?: 'line' | 'segmented'
  'aria-label'?: string
}

type TabsMode = 'tabs' | 'segmented'

const ARROW_KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']

function tabItemClasses(variant: 'line' | 'segmented', selected: boolean) {
  if (variant === 'segmented') {
    // The kit's segment (.ef-seg button, theme components.css): 36px, 14/600, the chosen one lifts.
    return cn(
      // A segment not reached yet is the tertiary text the kit draws, never a faded control (DR-072).
      'inline-flex items-center justify-center disabled:pointer-events-none disabled:text-[rgb(var(--text-tertiary))]',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]'
    )
  }
  return cn(
    'relative inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors duration-fast ease-standard',
    'disabled:pointer-events-none disabled:opacity-50',
    'px-4 py-3',
    selected
      ? 'text-[rgb(var(--text-primary))]'
      : 'text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
    focusRing
  )
}

const TabsImpl = forwardRef<HTMLDivElement, TabsProps & { mode: TabsMode }>(
  (
    { className, tabs, value, onChange, variant = 'line', mode, inline, 'aria-label': ariaLabel = 'Tabs', ...props },
    ref
  ) => {
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])
    const isTablist = mode === 'tabs'
    // Unique per Tabs instance so the framer shared-layout slide animation
    // never bleeds between two tab bars rendered on the same page.
    const underlineId = useId()

    // WAI-ARIA tabs and radio groups (the kit's segmented control is a radiogroup):
    // roving tabindex, and arrow/Home/End move the choice between enabled items.
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (!ARROW_KEYS.includes(event.key)) return
      const enabled = tabs.map((tab, index) => (tab.disabled ? -1 : index)).filter((index) => index >= 0)
      if (enabled.length === 0) return
      event.preventDefault()
      const currentPos = Math.max(0, enabled.indexOf(tabs.findIndex((tab) => tab.id === value)))
      let nextPos = currentPos
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
          nextPos = (currentPos + 1) % enabled.length
          break
        case 'ArrowLeft':
        case 'ArrowUp':
          nextPos = (currentPos - 1 + enabled.length) % enabled.length
          break
        case 'Home':
          nextPos = 0
          break
        case 'End':
          nextPos = enabled.length - 1
          break
      }
      const nextIndex = enabled[nextPos]
      const nextTab = tabs[nextIndex]
      if (nextTab) {
        onChange(nextTab.id)
        buttonRefs.current[nextIndex]?.focus()
      }
    }

    const Bar = (inline ? 'span' : 'div') as 'div'

    return (
      <Bar
        ref={ref}
        role={isTablist ? 'tablist' : 'radiogroup'}
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className={cn(
          variant === 'segmented' ? 'ef-seg' : 'flex border-b border-[rgb(var(--border-secondary))]',
          className
        )}
        {...props}
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === value

          return (
            <button
              key={tab.id}
              ref={(node) => {
                buttonRefs.current[index] = node
              }}
              type="button"
              role={isTablist ? 'tab' : 'radio'}
              id={isTablist && tab.panelId ? `${tab.panelId}-tab` : undefined}
              aria-controls={isTablist ? tab.panelId : undefined}
              aria-selected={isTablist ? selected : undefined}
              aria-checked={isTablist ? undefined : selected}
              aria-label={tab.ariaLabel}
              tabIndex={selected || (!tabs.some((t) => t.id === value) && index === 0) ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => !tab.disabled && onChange(tab.id)}
              className={tabItemClasses(variant, selected)}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined ? (
                <span
                  aria-label={tab.badgeLabel}
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs tabular-nums',
                    selected
                      ? 'bg-[rgb(var(--action-primary-bg)/0.12)] text-[rgb(var(--action-secondary-fg))]'
                      : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
                  )}
                >
                  {tab.badge}
                </span>
              ) : typeof tab.count === 'number' ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs',
                    selected
                      ? 'bg-[rgb(var(--action-primary-bg)/0.12)] text-[rgb(var(--action-secondary-fg))]'
                      : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
              {/* Sliding active-underline (line variant only). framer-motion
                  shared-layout animates the bar between tabs on selection. */}
              {variant === 'line' && selected ? (
                <motion.span
                  layoutId={underlineId}
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-px h-0.5 rounded-t-full bg-[rgb(var(--border-focus))]"
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              ) : null}
            </button>
          )
        })}
      </Bar>
    )
  }
)

TabsImpl.displayName = 'TabsImpl'

export const Tabs = forwardRef<HTMLDivElement, TabsProps>((props, ref) => (
  <TabsImpl ref={ref} mode="tabs" {...props} />
))

Tabs.displayName = 'Tabs'

export const SegmentedControl = forwardRef<HTMLDivElement, TabsProps>(
  ({ variant = 'segmented', ...props }, ref) => (
    <TabsImpl ref={ref} mode="segmented" variant={variant} {...props} />
  )
)

SegmentedControl.displayName = 'SegmentedControl'
