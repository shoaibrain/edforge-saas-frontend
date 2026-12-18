/**
 * A screen's actions in the shell's top bar (FS-7; kit `phoneBar()` `.pact` /
 * `.pcirc`, `ipadHead()` `.ih-act` and `ipadAction`).
 *
 * A page calls `usePageActions` once, on every device. The shell draws them:
 * - a phone: at the bar's end, before you (the 36px avatar) inside a module;
 * - a tablet in the hand: in the head, inert and hidden until the title is
 *   under it; with `ipadAtRest`, at rest too;
 * - a desktop, or a tablet with a pointer: nowhere; they stay in the page head.
 * The hook returns true where the bar shows them at rest, so the page leaves
 * them out of its own head (one of each per screen).
 *
 * P-2: one filled button per screen. A second `filled` is drawn plain.
 */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import {
  getPageActions,
  publishPageActions,
  subscribePhoneChrome,
  type BarAction,
  type PageActions,
  type PageActionsHandle,
} from '@edforge/config/phone-chrome'
import { cn, focusRingInset } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'

export type { BarAction }

const TOUCH = '(hover: none) and (pointer: coarse)'

/** The most the bar carries: more would crowd the title out on a 390px phone. */
export const MAX_BAR_ACTIONS = 2

/**
 * Publish the screen's top-bar actions while it is mounted; null or an empty
 * list publishes nothing. Returns true where the shell's bar shows them at
 * rest, so the page leaves them out of its own head.
 */
export function usePageActions(actions: BarAction[] | null | undefined, options: { ipadAtRest?: boolean } = {}): boolean {
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const handle = useRef<PageActionsHandle | null>(null)
  const value: PageActions | null = actions && actions.length > 0 ? { actions, ipadAtRest: options.ipadAtRest } : null
  useLayoutEffect(() => {
    if (!value) {
      handle.current?.release()
      handle.current = null
    } else if (handle.current) {
      handle.current.update(value)
    } else {
      handle.current = publishPageActions(value)
    }
  })
  useLayoutEffect(
    () => () => {
      handle.current?.release()
      handle.current = null
    },
    [],
  )
  if (!value) return false
  if (phone) return true
  return touch && options.ipadAtRest === true
}

/** The actions the screen on show published for the top bar (the shell reads these). */
export function usePublishedPageActions(): PageActions | null {
  return useSyncExternalStore(subscribePhoneChrome, getPageActions, () => null)
}

/** The bar's actions, at most two, with one filled at most (P-2). */
export function barActionsToDraw(actions: readonly BarAction[]): Array<BarAction & { kind: NonNullable<BarAction['kind']> }> {
  let filled = false
  return actions.slice(0, MAX_BAR_ACTIONS).map((action) => {
    let kind = action.kind ?? 'plain'
    if (kind === 'filled') {
      if (filled) kind = 'plain'
      filled = true
    }
    return { ...action, kind }
  })
}

export interface BarActionButtonsProps {
  actions: readonly BarAction[]
  /** `phone`: the 52px bar (short words, 15 / 600). `ipad`: the 56px head (full words, 14, icons). */
  variant: 'phone' | 'ipad'
  className?: string
}

// The 36px controls reach 44px with their ::after (kit `.pact::after`, `.pcirc::after`).
const HIT = 'relative after:absolute after:-inset-1 after:content-[""]'

/**
 * The bar's actions as the kit draws them. Words on glass are text-primary or
 * tint-ink, never the tint (DK-7); only the filled pill takes the tint.
 */
export function BarActionButtons({ actions, variant, className }: BarActionButtonsProps) {
  const drawn = barActionsToDraw(actions)
  if (drawn.length === 0) return null
  const phone = variant === 'phone'
  return (
    <span data-bar-actions={variant} className={cn('flex flex-none items-center', phone ? 'gap-1' : 'gap-2', className)}>
      {drawn.map((action) => {
        const Icon = action.icon
        const words = phone ? action.short ?? action.label : action.label
        if (action.kind === 'circle') {
          return (
            <button
              key={action.label}
              type="button"
              aria-label={action.label}
              onClick={action.onPress}
              disabled={action.enabled === false}
              data-bar-action="circle"
              className={cn(
                'ef-glass-clear-control ef-press grid h-9 w-9 flex-none place-items-center rounded-full text-[rgb(var(--text-primary))] disabled:opacity-50',
                HIT,
                focusRingInset,
              )}
            >
              {Icon && <Icon aria-hidden="true" className="h-5 w-5" />}
            </button>
          )
        }
        const filled = action.kind === 'filled'
        return (
          <button
            key={action.label}
            type="button"
            aria-label={words !== action.label ? action.label : undefined}
            onClick={action.onPress}
            disabled={action.enabled === false}
            data-bar-action={action.kind}
            className={cn(
              'ef-press inline-flex h-9 flex-none items-center gap-1.5 whitespace-nowrap rounded-full font-semibold disabled:opacity-50',
              phone ? 'text-phone-subhead leading-5' : 'text-sm leading-5',
              filled
                ? 'bg-[rgb(var(--tint))] px-3.5 text-[rgb(var(--on-tint))]'
                : phone
                  ? 'px-1.5 text-[rgb(var(--tint-ink))]'
                  : 'ef-glass-clear-control px-3.5 text-[rgb(var(--tint-ink))]',
              HIT,
              focusRingInset,
            )}
          >
            {!phone && Icon && <Icon aria-hidden="true" className="h-4 w-4 flex-none" />}
            {words}
          </button>
        )
      })}
    </span>
  )
}
