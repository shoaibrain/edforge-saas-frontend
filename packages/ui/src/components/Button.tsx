import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, focusRing } from '../utils'

// The kit's button (.ef-btn): its press, easing and disabled look, and 44px high on touch.
const KIT = 'transition-[background-color,transform,color] duration-fast [transition-timing-function:var(--ease-out),var(--ease-spring),ease] active:[transform:scale(.96)] motion-reduce:transition-[background-color] motion-reduce:[transition-timing-function:var(--ease-out)] motion-reduce:active:[transform:none] disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-45 disabled:active:[transform:none] aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:active:[transform:none] touch:h-11'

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
          'font-medium transition-all duration-200 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] active:bg-[rgb(var(--action-primary-bg-active))] shadow-sm',
        secondary:
          'font-medium transition-all duration-200 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-elevated))] active:opacity-80',
        outline:
          'font-medium transition-all duration-200 border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] active:opacity-80',
        ghost:
          'font-medium transition-all duration-200 text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] active:opacity-80',
        tonal:
          'font-medium transition-all duration-200 border border-[rgb(var(--state-info-border)/0.35)] bg-[rgb(var(--state-info-bg)/0.35)] text-[rgb(var(--state-info-fg))] hover:bg-[rgb(var(--state-info-bg)/0.55)] active:opacity-80',
        danger:
          'font-medium transition-all duration-200 bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95 active:brightness-90 shadow-sm',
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
    compoundVariants: [{ variant: ['plain', 'filled', 'plain-ink', 'gray', 'danger-text', 'danger-fill'], class: 'rounded-xl leading-5.5' }],
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  isLoading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, isLoading, children, disabled, ...props },
    ref
  ) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>Loading...</span>
          </>
        ) : (
          children
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'

export { buttonVariants }

