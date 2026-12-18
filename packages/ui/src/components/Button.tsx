import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../utils'

const buttonVariants = cva(
  // Base styles — use theme-aware focus ring. `ef-motion` is a motion hook only:
  // any lucide icon inside the button nudges on hover/focus (see @edforge/theme
  // icon-motion.css). It is functionally inert otherwise — the accent focus-ring
  // rule no-ops without an inherited `--accent`, and Tailwind's focus ring wins.
  cn(
    'ef-motion ef-btn inline-flex items-center justify-center font-medium disabled:opacity-50 disabled:pointer-events-none',
    focusRing
  ),
  {
    variants: {
      variant: {
        primary:
          'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] active:bg-[rgb(var(--action-primary-bg-active))] shadow-sm',
        secondary:
          'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-elevated))] active:opacity-80',
        outline:
          'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] active:opacity-80',
        ghost:
          'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] active:opacity-80',
        tonal:
          'border border-[rgb(var(--state-info-border)/0.35)] bg-[rgb(var(--state-info-bg)/0.35)] text-[rgb(var(--state-info-fg))] hover:bg-[rgb(var(--state-info-bg)/0.55)] active:opacity-80',
        danger:
          'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95 active:brightness-90 shadow-sm',
        link: 'ef-btn-flat text-[rgb(var(--action-secondary-fg))] underline-offset-4 hover:underline',
      },
      size: {
        // Phones: 44px tap targets (Apple HIG); desktop keeps the compact heights.
        sm: 'h-8 phone:h-11 px-3 text-sm rounded-lg gap-1.5',
        md: 'h-10 phone:h-11 px-4 text-sm rounded-lg gap-2',
        lg: 'h-12 px-6 text-base rounded-xl gap-2',
        icon: 'h-10 w-10 phone:h-11 phone:w-11 rounded-lg',
      },
    },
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
   * Saving (M-11): the label and the width stay, clicks are ignored (no
   * second request) without moving focus, and after 300ms the leading icon
   * becomes a spinner, so a quick save never flashes one.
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
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-disabled={(busy && !disabled) || undefined}
        data-busy={busy ? (spinner ? 'spinner' : '') : undefined}
        onClick={guardedClick}
        {...props}
      >
        {spinner && (
          <svg
            className="ef-btn-spinner h-4 w-4 shrink-0 animate-spin"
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

