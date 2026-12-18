/**
 * A loading region (M-14): nothing for the first 400ms, so a quick answer
 * never flashes a skeleton; then the skeleton in the page's final shape,
 * faded in over 150ms. Marked `aria-busy` with one status line for screen
 * readers. Never a spinner, never a pulse.
 *
 * Pass the shape as children, built from the Skeleton parts; eight skeleton
 * rows are the default.
 */
import { forwardRef, useEffect, useState, type HTMLAttributes, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { SkeletonRows } from '../Skeleton'

export const LOADING_DELAY_MS = 400

export interface LoadingStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Read by screen readers: "Loading students". */
  label?: ReactNode
  /** The skeleton in the page's final shape. */
  children?: ReactNode
  /** Room around the region. */
  size?: 'inline' | 'card' | 'page'
  /** Wait before the skeleton shows; 400ms by default. */
  delayMs?: number
}

const sizeClasses = {
  inline: '',
  card: '',
  page: 'py-2',
} satisfies Record<NonNullable<LoadingStateProps['size']>, string>

export const LoadingState = forwardRef<HTMLDivElement, LoadingStateProps>(
  ({ className, label, children, size = 'card', delayMs = LOADING_DELAY_MS, ...props }, ref) => {
    const { t } = useTranslation('common')
    const reduce = useReducedMotion()
    const [shown, setShown] = useState(delayMs <= 0)

    useEffect(() => {
      if (delayMs <= 0) return
      const timer = window.setTimeout(() => setShown(true), delayMs)
      return () => window.clearTimeout(timer)
    }, [delayMs])

    return (
      <div
        ref={ref}
        role="status"
        aria-live="polite"
        aria-busy="true"
        data-loading=""
        className={cn(sizeClasses[size], className)}
        {...props}
      >
        <span className="sr-only">{label ?? t('states.loading', { defaultValue: 'Loading' })}</span>
        {shown ? (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          >
            {children ?? <SkeletonRows />}
          </motion.div>
        ) : null}
      </div>
    )
  },
)

LoadingState.displayName = 'LoadingState'

/**
 * Data replacing a skeleton: a 150ms fade in (none under Reduce Motion).
 * Wrap the loaded content so the change from LoadingState is a cross-fade.
 */
export function Loaded({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  )
}
