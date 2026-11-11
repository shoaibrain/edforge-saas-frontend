import { forwardRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../utils'
import { Heading } from '../typography/Heading'
import { Text } from '../typography/Text'
import { Sheet } from '../Sheet'
import { useIsPhone } from '../../hooks/useBreakpoint'

/**
 * PageHeader has three modes:
 *
 * - `titled` (default) — the classic title / description / actions / breadcrumbs
 *   header used by detail, settings, and form pages. Renders an <h1>.
 * - `pagebar` — the handoff operator surface ①: right-aligned page actions with
 *   an optional breadcrumb row and NO <h1>/subtitle (the breadcrumb names the
 *   page, the StatBand summarizes it). Used by list/dashboard pages. The app is
 *   always scoped to the current academic year, so no year chip / date is shown.
 * - `greeting` — the Home dashboard variant: a "Good morning, {firstName} 👋"
 *   greeting on the left and page actions on the right. Same footprint/props
 *   shape as pagebar (actions[]), also with NO <h1>.
 *
 * `mode` is optional and defaults to `titled`, so existing `<PageHeader title=…>`
 * callers keep compiling unchanged.
 *
 * Phones (<640px): pagebar/greeting actions collapse to one row — the
 * primary action stays a button and every other action moves into a "⋯"
 * button that opens a bottom-sheet action list.
 */
export interface PageHeaderTitledProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  mode?: 'titled'
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  breadcrumbs?: ReactNode
}

export interface PageHeaderAction {
  label: string
  icon?: ReactNode
  primary?: boolean
  onClick?: () => void
  disabled?: boolean
  ariaLabel?: string
}

export interface PageHeaderPagebarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  mode: 'pagebar'
  /** Right-aligned page actions (primary last). */
  actions?: PageHeaderAction[]
  /** Phone "⋯" button label + action-sheet title. Default "More actions". */
  moreActionsLabel?: string
  breadcrumbs?: ReactNode
  /**
   * Top-left header slot — the Attention Corner pill mounts here, balancing
   * the primary actions on the right (same row, same height).
   */
  attention?: ReactNode
}

export interface PageHeaderGreetingProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  mode: 'greeting'
  /** Full greeting line, e.g. "Good morning, Shoaib". */
  greeting: ReactNode
  /** Show the waving-hand emoji after the greeting (default true). Gated on reduced-motion. */
  wave?: boolean
  /** Right-aligned page actions (primary last). */
  actions?: PageHeaderAction[]
  /** Phone "⋯" button label + action-sheet title. Default "More actions". */
  moreActionsLabel?: string
  breadcrumbs?: ReactNode
}

export type PageHeaderProps =
  | PageHeaderTitledProps
  | PageHeaderPagebarProps
  | PageHeaderGreetingProps

const ACTION_BUTTON_BASE =
  'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50'

function actionToneClass(primary?: boolean) {
  return primary
    ? 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]'
    : 'border border-[rgb(var(--border-primary)/0.35)] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]'
}

/**
 * Phone split: the visible action is the last `primary` one (or the only
 * action); everything else goes behind "⋯".
 */
export function splitPhoneActions(actions: PageHeaderAction[]): {
  visible?: PageHeaderAction
  overflow: PageHeaderAction[]
} {
  if (actions.length === 1) return { visible: actions[0], overflow: [] }
  let index = -1
  actions.forEach((a, i) => {
    if (a.primary) index = i
  })
  if (index < 0) return { visible: undefined, overflow: actions }
  return { visible: actions[index], overflow: actions.filter((_, i) => i !== index) }
}

/** Right-aligned page-action buttons, shared by pagebar + greeting modes. */
function PageActions({
  actions,
  moreActionsLabel = 'More actions',
}: {
  actions?: PageHeaderAction[]
  moreActionsLabel?: string
}) {
  const isPhone = useIsPhone()
  const [sheetOpen, setSheetOpen] = useState(false)
  if (!actions?.length) return null

  if (isPhone) {
    const { visible, overflow } = splitPhoneActions(actions)
    return (
      <div className="flex min-w-0 items-center justify-end gap-2" data-page-actions="phone">
        {overflow.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label={moreActionsLabel}
              aria-haspopup="dialog"
              aria-expanded={sheetOpen}
              title={moreActionsLabel}
              className={cn(
                'inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-colors',
                focusRing,
                actionToneClass(false),
              )}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>
            <Sheet
              open={sheetOpen}
              onClose={() => setSheetOpen(false)}
              title={moreActionsLabel}
              padded={false}
            >
              <ul role="list" className="flex flex-col py-1" data-page-actions-sheet="">
                {overflow.map((action, i) => (
                  <li key={`${action.label}-${i}`}>
                    <button
                      type="button"
                      disabled={action.disabled}
                      aria-label={action.ariaLabel ?? action.label}
                      onClick={() => {
                        setSheetOpen(false)
                        action.onClick?.()
                      }}
                      className={cn(
                        'flex min-h-12 w-full items-center gap-3 px-4 text-start text-sm font-medium text-[rgb(var(--text-primary))]',
                        'transition-colors active:bg-[rgb(var(--background-tertiary))] disabled:opacity-50',
                        '[&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-[rgb(var(--text-tertiary))]',
                        focusRingInset,
                      )}
                    >
                      {action.icon ? <span className="flex-shrink-0">{action.icon}</span> : null}
                      <span className="min-w-0 flex-1 truncate">{action.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Sheet>
          </>
        )}
        {visible && (
          <button
            type="button"
            onClick={visible.onClick}
            disabled={visible.disabled}
            aria-label={visible.ariaLabel ?? visible.label}
            className={cn(
              ACTION_BUTTON_BASE,
              'min-w-0',
              focusRing,
              actionToneClass(visible.primary),
            )}
          >
            {visible.icon ? <span className="flex-shrink-0">{visible.icon}</span> : null}
            <span className="truncate">{visible.label}</span>
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {actions.map((action, i) => (
        <button
          key={`${action.label}-${i}`}
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          aria-label={action.ariaLabel ?? action.label}
          className={cn(ACTION_BUTTON_BASE, focusRing, actionToneClass(action.primary))}
        >
          {action.icon}
          {action.label}
        </button>
      ))}
    </div>
  )
}

const PageBar = forwardRef<HTMLDivElement, PageHeaderPagebarProps>(
  ({ className, actions, breadcrumbs, attention, moreActionsLabel, mode: _mode, ...props }, ref) => {
    // No year chip / date anymore — an empty pagebar renders nothing.
    if (!breadcrumbs && !actions?.length && !attention) return null
    return (
      <div ref={ref} className={cn('flex flex-col gap-3', className)} {...props}>
        {breadcrumbs ? <div className="text-sm text-[rgb(var(--text-tertiary))]">{breadcrumbs}</div> : null}
        {actions?.length || attention ? (
          // Phones keep one row: the attention pill shrinks, the actions
          // collapse to primary + "⋯" (see PageActions).
          <div className="flex flex-nowrap items-center justify-between gap-2 sm:flex-wrap sm:gap-3">
            <div className="flex min-w-0 items-center">{attention}</div>
            <PageActions actions={actions} moreActionsLabel={moreActionsLabel} />
          </div>
        ) : null}
      </div>
    )
  },
)
PageBar.displayName = 'PageBar'

const GreetingHeader = forwardRef<HTMLDivElement, PageHeaderGreetingProps>(
  ({ className, greeting, wave = true, actions, breadcrumbs, moreActionsLabel, mode: _mode, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col gap-3', className)} {...props}>
      {breadcrumbs ? <div className="text-sm text-[rgb(var(--text-tertiary))]">{breadcrumbs}</div> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-[rgb(var(--text-primary))]">
            {greeting}
            {wave ? (
              <span className="ml-1.5 inline-block" role="img" aria-label="waving hand">
                👋
              </span>
            ) : null}
          </p>
        </div>
        <PageActions actions={actions} moreActionsLabel={moreActionsLabel} />
      </div>
    </div>
  ),
)
GreetingHeader.displayName = 'GreetingHeader'

const TitledHeader = forwardRef<HTMLDivElement, PageHeaderTitledProps>(
  ({ className, title, description, actions, breadcrumbs, mode: _mode, ...props }, ref) => (
    <div ref={ref} className={cn('space-y-3', className)} {...props}>
      {breadcrumbs ? <div className="text-sm text-[rgb(var(--text-tertiary))]">{breadcrumbs}</div> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Heading level={1} variant="page">
            {title}
          </Heading>
          {description ? (
            <Text variant="secondary" className="max-w-3xl">
              {description}
            </Text>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  ),
)
TitledHeader.displayName = 'TitledHeader'

export const PageHeader = forwardRef<HTMLDivElement, PageHeaderProps>((props, ref) => {
  if (props.mode === 'pagebar') {
    return <PageBar ref={ref} {...props} />
  }
  if (props.mode === 'greeting') {
    return <GreetingHeader ref={ref} {...props} />
  }
  return <TitledHeader ref={ref} {...props} />
})

PageHeader.displayName = 'PageHeader'
