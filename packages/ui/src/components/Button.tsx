import { forwardRef, useCallback, useEffect, useState, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../utils'

// The kit's button (.ef-btn): its press, easing and disabled look, and 44px high on touch.
const KIT = 'transition-[background-color,transform,color] duration-fast [transition-timing-function:var(--ease-out),var(--ease-spring),ease] active:[transform:scale(.96)] motion-reduce:transition-[background-color] motion-reduce:[transition-timing-function:var(--ease-out)] motion-reduce:active:[transform:none] disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-45 disabled:active:[transform:none] aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:active:[transform:none] touch:h-11'

// sm, md and icon keep their drawn size; on a touch screen an unseen area around them takes
// taps out to 44px. Not on `link`, which sits inside lines of text; the kit variants are 44 already.
const HIT =
  "relative touch:after:absolute touch:after:left-1/2 touch:after:top-1/2 touch:after:size-full touch:after:min-h-11 touch:after:min-w-11 touch:after:-translate-x-1/2 touch:after:-translate-y-1/2 touch:after:content-['']"

const buttonVariants = cva(
  // Base styles — use theme-aware focus ring. `ef-motion` is a motion hook only:
  // any lucide icon inside the button nudges on hover/focus (see @edforge/theme
  // icon-motion.css). It is functionally inert otherwise — the accent focus-ring
  // rule no-ops without an inherited `--accent`, and Tailwind's focus ring wins.
  cn(
    'ef-motion inline-flex items-center justify-center disabled:opacity-50 disabled:pointer-events-none',
    focusRing
  ),
  {
    variants: {
      variant: {
        primary:
          'font-semibold transition-all duration-200 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] active:bg-[rgb(var(--action-primary-bg-active))]',
        secondary:
          'font-semibold transition-all duration-200 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-elevated))] active:opacity-80',
        outline:
          'font-semibold transition-all duration-200 border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] active:opacity-80',
        ghost:
          'font-semibold transition-all duration-200 text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] active:opacity-80',
        tonal:
          'font-semibold transition-all duration-200 border border-[rgb(var(--state-info-border)/0.35)] bg-[rgb(var(--state-info-bg)/0.35)] text-[rgb(var(--state-info-fg))] hover:bg-[rgb(var(--state-info-bg)/0.55)] active:opacity-80',
        danger:
          'font-semibold transition-all duration-200 bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95 active:brightness-90',
        link: 'font-medium transition-all duration-200 text-[rgb(var(--action-secondary-fg))] underline-offset-4 hover:underline',
        // The kit's tinted plain button (.ef-btn.plain), as on "Import students": tint text, a
        // tint-soft wash on hover, a .96 press, 12px corners; 44px high on touch, text stays 14/22 (ruling f on #1548).
        // The kit's filled button (.ef-btn.filled), as on "Admit a student": tint ground, on-tint
        // text, tint-pressed on hover; the same size, press and disabled look as plain.
        filled:
          cn('bg-[rgb(var(--tint))] font-semibold text-[rgb(var(--on-tint))] [&_svg]:size-[18px] hover:bg-[rgb(var(--tint-pressed))]', KIT),
        plain:
          cn('bg-transparent font-semibold text-[rgb(var(--tint))] [&_svg]:size-[18px] hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]', KIT),
        // .ef-btn.plain.ink: plain in tint-ink, for a quiet way on that is not the page's action.
        'plain-ink': cn('bg-transparent font-semibold text-[rgb(var(--tint-ink))] [&_svg]:size-[18px] hover:bg-[rgb(var(--tint-soft))]', KIT),
        // .ef-btn.gray: tertiary ground, primary text, a 3% darker hover.
        gray: cn('bg-[rgb(var(--background-tertiary))] font-semibold text-[rgb(var(--text-primary))] [&_svg]:size-[18px] hover:brightness-[.97]', KIT),
        // .ef-btn.danger-text: a removal said in danger text, a danger wash on hover.
        'danger-text': cn('bg-transparent font-semibold text-[rgb(var(--state-danger-fg))] [&_svg]:size-[18px] hover:bg-[rgb(var(--state-danger-bg))]', KIT),
        // .ef-btn.danger-fill: the red button that confirms a removal.
        'danger-fill': cn('bg-[rgb(var(--action-danger-bg))] font-semibold text-[rgb(var(--action-danger-fg))] [&_svg]:size-[18px]', KIT),
      },
      size: {
        // Phones: 44px tap targets (Apple HIG); desktop keeps the compact heights.
        sm: 'h-8 phone:h-11 px-3 text-sm rounded-lg gap-1.5',
        md: 'h-10 phone:h-11 px-4 text-sm rounded-lg gap-2',
        lg: 'h-12 px-6 text-base rounded-xl gap-2',
        icon: 'h-10 w-10 phone:h-11 phone:w-11 rounded-lg',
      },
    },
    compoundVariants: [
      { variant: ['plain', 'filled', 'plain-ink', 'gray', 'danger-text', 'danger-fill'], class: 'rounded-xl leading-5.5' },
      { variant: ['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger'], size: ['sm', 'md', 'icon'], class: HIT },
      // The kit has one button (.ef-btn): 14/22 semibold, 12px corners, an 18px glyph, no shadow. The older names wear it too.
      { variant: ['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger'], class: 'rounded-xl' },
      { variant: ['primary', 'secondary', 'outline', 'ghost', 'tonal', 'danger'], size: ['sm', 'md'], class: 'leading-5.5 [&_svg]:size-[18px]' },
    ],
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  /**
   * Saving (M-11, R-20): the label and the width stay, clicks are ignored (no
   * second request) without moving focus, and after 300ms a spinner shows, so
   * a quick save never flashes one. It takes the leading icon's place, or sits
   * over the start padding when there is none.
   */
  isLoading?: boolean
}

/** A save quicker than this shows no spinner at all (M-11). */
export const BUSY_SPINNER_DELAY_MS = 300

function useDelayedFlag(on: boolean, delayMs: number): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!on) {
      setShown(false)
      return
    }
    const timer = window.setTimeout(() => setShown(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [on, delayMs])
  return on && shown
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, isLoading, children, disabled, onClick, ...props },
    ref
  ) => {
    const busy = Boolean(isLoading)
    const spinner = useDelayedFlag(busy, BUSY_SPINNER_DELAY_MS)
    // Only the DOM tells a leading icon from a trailing one: the label between them is a text node.
    const [iconSlot, setIconSlot] = useState(false)
    const placeSpinner = useCallback((node: SVGSVGElement | null) => {
      const next = node?.nextSibling
      if (node) setIconSlot(next instanceof Element && next.matches('svg, .nav-ico'))
    }, [])
    // Busy stays focusable (a disabled button drops focus to the page), so it
    // refuses the click itself; that also stops a form's Enter-key submit.
    const guardedClick = (event: MouseEvent<HTMLButtonElement>) => {
      if (busy) {
        event.preventDefault()
        return
      }
      onClick?.(event)
    }
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), spinner && !iconSlot && 'relative', className)}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-disabled={(busy && !disabled) || undefined}
        data-busy={busy ? (spinner ? 'spinner' : '') : undefined}
        onClick={guardedClick}
        {...props}
      >
        {spinner && (
          <svg
            ref={placeSpinner}
            className={cn(
              'ef-btn-spinner animate-spin',
              iconSlot ? 'ef-btn-spinner--slot h-4 w-4 shrink-0' : 'absolute start-0.5 top-1/2',
              // sm has 12px of padding, so its mark is 8px to stay clear of the label. Important, because the
              // button's own 18px icon rule would otherwise stretch it over the words.
              !iconSlot && (size === 'sm' ? '-mt-1 h-2! w-2!' : '-mt-1.5 h-3! w-3!'),
            )}
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        )}
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'

export { buttonVariants }

