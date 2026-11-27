/**
 * Settings Shared Components
 * 
 * Reusable components for the Settings module with fluid animations
 * and consistent styling across all settings pages.
 */

import { useState, useEffect, useCallback, useId, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import {
  ChevronDown,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Hourglass,
  Info,
  X,
  type LucideIcon
} from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@/lib/utils'
import { usePendingBackend, type PendingBackendItem } from '@/lib/settings/pending-backend'

// ============================================================================
// ANIMATION VARIANTS
// ============================================================================

const springTransition = { type: 'spring', stiffness: 300, damping: 25 }

const staggerChildren = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
}

const fadeInUp = {
  hidden: { opacity: 0, y: 10 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: springTransition,
  },
}

// ============================================================================
// SETTINGS PAGE HEADER
// ============================================================================

export interface SettingsPageHeaderProps {
  title: string
  description?: string
  icon?: LucideIcon
  action?: ReactNode
  className?: string
}

export function SettingsPageHeader({
  title,
  description,
  icon: Icon,
  action,
  className
}: SettingsPageHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springTransition}
      className={cn('flex items-center justify-between', className)}
    >
      <div className="flex items-center gap-2.5">
        {Icon && <Icon className="w-5 h-5 text-[rgb(var(--text-tertiary))]" />}
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold text-[rgb(var(--text-primary))] tracking-tight">{title}</h1>
          {description && (
            <span className="hidden sm:inline text-sm text-[rgb(var(--text-tertiary))]">{description}</span>
          )}
        </div>
      </div>
      {action}
    </motion.div>
  )
}

// ============================================================================
// SETTINGS SECTION (Collapsible)
// ============================================================================

export interface SettingsSectionProps {
  title: string
  description?: string
  icon?: LucideIcon
  children: ReactNode
  defaultOpen?: boolean
  collapsible?: boolean
  className?: string
}

export function SettingsSection({
  title,
  description,
  icon: Icon,
  children,
  defaultOpen = true,
  collapsible = false,
  className,
}: SettingsSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  return (
    <motion.div
      variants={fadeInUp}
      className={cn(
        'rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] overflow-hidden',
        className
      )}
    >
      {/* Section Header */}
      <div
        className={cn(
          'flex items-center gap-3 p-4',
          collapsible && 'cursor-pointer hover:bg-[rgb(var(--background-tertiary))] transition-colors'
        )}
        onClick={() => collapsible && setIsOpen(!isOpen)}
      >
        {Icon && (
          <div className="p-2 rounded-lg bg-[rgb(var(--background-tertiary))]">
            <Icon className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] " />
          </div>
        )}
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
          {description && (
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{description}</p>
          )}
        </div>
        {collapsible && (
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={springTransition}
          >
            <ChevronDown className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
          </motion.div>
        )}
      </div>

      {/* Section Content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="p-4 pt-0 space-y-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ============================================================================
// SETTINGS CARD — a white card: a head (title, one line, actions), a body and
// an optional foot line.
// ============================================================================

export interface SettingsCardProps {
  title?: ReactNode
  description?: ReactNode
  /** Controls at the right of the head. */
  actions?: ReactNode
  /** A quiet line under a rule, e.g. "Changes save as you make them." */
  footer?: ReactNode
  children?: ReactNode
  as?: 'section' | 'aside'
  /** Names the card when it has no title. */
  label?: string
  className?: string
  bodyClassName?: string
}

export function SettingsCard({
  title,
  description,
  actions,
  footer,
  children,
  as: Tag = 'section',
  label,
  className,
  bodyClassName,
}: SettingsCardProps) {
  const headingId = useId()
  return (
    <Tag
      aria-labelledby={title ? headingId : undefined}
      aria-label={title ? undefined : label}
      className={cn(
        'rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))]',
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start gap-3 px-5.5 pt-4.5">
          <div className="min-w-0">
            {title && (
              <h2 id={headingId} className="m-0 flex items-center gap-2 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">
                {title}
              </h2>
            )}
            {description && <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{description}</p>}
          </div>
          {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children !== undefined && children !== null && (
        <div className={cn('flex flex-col gap-4 px-5.5 pb-5 pt-4', bodyClassName)}>{children}</div>
      )}
      {footer && (
        <div className="flex items-center gap-2.5 border-t border-[rgb(var(--border-secondary))] px-5.5 py-3 text-sm text-[rgb(var(--text-tertiary))]">
          {footer}
        </div>
      )}
    </Tag>
  )
}

// ============================================================================
// SETTINGS ROW — a setting: its name and one line on the left, its value or
// control on the right. Rows stack inside a card body with rules between them.
// ============================================================================

export interface SettingsRowProps {
  title: ReactNode
  description?: ReactNode
  /** The value or control. */
  action?: ReactNode
  icon?: LucideIcon
  /** Stack the control under the text, for wide controls such as chips. */
  stacked?: boolean
  className?: string
}

export function SettingsRow({ icon: Icon, title, description, action, stacked, className }: SettingsRowProps) {
  const titleId = useId()
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className={cn(
        'grid items-center gap-4 border-t border-[rgb(var(--border-secondary))] py-3.5 first:border-t-0 first:pt-1',
        stacked ? 'grid-cols-1 gap-2.5' : 'grid-cols-[minmax(0,1fr)_auto]',
        className,
      )}
    >
      <span className="flex min-w-0 items-start gap-3">
        {Icon && <Icon className="mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
        <span className="min-w-0">
          <b id={titleId} className="block text-sm font-semibold text-[rgb(var(--text-primary))]">
            {title}
          </b>
          {description && <span className="block text-sm text-[rgb(var(--text-secondary))]">{description}</span>}
        </span>
      </span>
      {action && (
        <span className={cn('flex flex-wrap items-center gap-2.5 text-sm font-semibold', !stacked && 'justify-end')}>{action}</span>
      )}
    </div>
  )
}

// ============================================================================
// SETTINGS TOGGLE ROW
// ============================================================================

export interface SettingsToggleRowProps {
  icon?: LucideIcon
  title: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  loading?: boolean
  className?: string
}

export function SettingsToggleRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  disabled = false,
  loading = false,
  className,
}: SettingsToggleRowProps) {
  const handleToggle = useCallback(() => {
    if (!disabled && !loading) {
      onChange(!checked)
    }
  }, [disabled, loading, checked, onChange])

  return (
    <div 
      className={cn(
        'flex items-center justify-between py-3 px-1',
        'border-b border-[rgb(var(--border-primary))] last:border-0',
        disabled && 'opacity-50',
        className
      )}
    >
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="p-1.5 rounded-lg bg-[rgb(var(--background-tertiary))]">
            <Icon className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
          </div>
        )}
        <div>
          <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{title}</p>
          {description && (
            <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{description}</p>
          )}
        </div>
      </div>

      {/* Toggle Switch */}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled || loading}
        onClick={handleToggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent',
          'transition-colors duration-200 ease-in-out',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-2',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-[rgb(var(--action-primary-bg))]' : 'bg-[rgb(var(--background-tertiary))]'
        )}
      >
        <motion.span
          animate={{ x: checked ? 20 : 2 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          className={cn(
            'pointer-events-none inline-block h-5 w-5 rounded-full shadow-lg ring-0',
            'bg-[rgb(var(--background-secondary))]'
          )}
        >
          {loading && (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <div className="w-3 h-3 border-2 border-[rgb(var(--border-focus)/0.35)] border-t-teal-500 rounded-full" />
            </motion.div>
          )}
        </motion.span>
      </button>
    </div>
  )
}

// ============================================================================
// SETTINGS ALERT
// ============================================================================

export type AlertType = 'success' | 'error' | 'warning' | 'info'

export interface SettingsAlertProps {
  type: AlertType
  message: string
  onDismiss?: () => void
  autoDismiss?: boolean
  autoDismissDelay?: number
  className?: string
}

const alertConfig: Record<AlertType, { icon: LucideIcon; bg: string; border: string; text: string }> = {
  success: {
    icon: CheckCircle2,
    bg: 'bg-[rgb(var(--state-success-bg)/0.18)]',
    border: 'border-[rgb(var(--state-success-border)/0.35)]',
    text: 'text-[rgb(var(--state-success-fg))] ',
  },
  error: {
    icon: XCircle,
    bg: 'bg-[rgb(var(--state-danger-bg)/0.18)]0/10',
    border: 'border-[rgb(var(--state-danger-border)/0.35)]',
    text: 'text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]',
  },
  warning: {
    icon: AlertCircle,
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    text: 'text-amber-600 dark:text-amber-400',
  },
  info: {
    icon: Info,
    bg: 'bg-[rgb(var(--state-info-bg)/0.18)]0/10',
    border: 'border-[rgb(var(--state-info-border)/0.35)]',
    text: 'text-[rgb(var(--state-info-fg))] dark:text-[rgb(var(--state-info-fg))]',
  },
}

export function SettingsAlert({
  type,
  message,
  onDismiss,
  autoDismiss = false,
  autoDismissDelay = 5000,
  className,
}: SettingsAlertProps) {
  const { icon: Icon, bg, border, text } = alertConfig[type]

  useEffect(() => {
    if (autoDismiss && onDismiss) {
      const timer = setTimeout(onDismiss, autoDismissDelay)
      return () => clearTimeout(timer)
    }
  }, [autoDismiss, autoDismissDelay, onDismiss])

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.95 }}
      transition={springTransition}
      className={cn(
        'flex items-center gap-3 p-3 rounded-lg border',
        bg, border, text,
        className
      )}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="text-sm flex-1">{message}</span>
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="p-0.5 rounded hover:bg-[rgb(var(--background-overlay)/0.05)] dark:hover:bg-[rgb(var(--background-primary)/0.05)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </motion.div>
  )
}

// ============================================================================
// QUICK ACTION PILL
// ============================================================================

export interface QuickActionProps {
  label: string
  icon: LucideIcon
  href: string
  delay?: number
  /** Signature glyph for this pill; falls back to the original icon + generic motion. */
  signature?: IconName
}

export function QuickActionPill({ label, icon: Icon, href, delay = 0, signature }: QuickActionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: delay * 0.05, duration: 0.3 }}
    >
      {/* ef-motion on the focusable <a> drives the icon signature on hover + focus-visible. */}
      <Link to={href} className="ef-motion block">
        <motion.div
          whileHover={{ scale: 1.02, y: -2 }}
          whileTap={{ scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 400, damping: 20 }}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-full',
            'border border-[rgb(var(--border-primary))]',
            'bg-[rgb(var(--background-secondary))]',
            'hover:bg-[rgb(var(--background-tertiary))] hover:border-[rgb(var(--border-focus)/0.35)]',
            'transition-colors cursor-pointer'
          )}
        >
          <AnimatedIcon
            name={signature}
            icon={Icon}
            size={16}
            applyAccent={false}
            className="text-[rgb(var(--text-tertiary))]"
          />
          <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{label}</span>
        </motion.div>
      </Link>
    </motion.div>
  )
}

// ============================================================================
// SETTINGS SKELETON
// ============================================================================

export interface SettingsSkeletonProps {
  rows?: number
  showHeader?: boolean
  className?: string
}

export function SettingsSkeleton({ 
  rows = 4, 
  showHeader = true,
  className 
}: SettingsSkeletonProps) {
  return (
    <div className={cn('space-y-6 animate-pulse', className)}>
      {/* Header Skeleton */}
      {showHeader && (
        <div className="flex items-center justify-between">
          <div>
            <div className="h-8 w-40 bg-[rgb(var(--background-tertiary))] rounded" />
            <div className="h-4 w-56 bg-[rgb(var(--background-tertiary))] rounded mt-2" />
          </div>
          <div className="h-10 w-24 bg-[rgb(var(--background-tertiary))] rounded" />
        </div>
      )}

      {/* Content Skeleton */}
      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div 
            key={i} 
            className="p-4 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]"
            style={{ animationDelay: `${i * 100}ms` }}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[rgb(var(--background-tertiary))] rounded-lg" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-32 bg-[rgb(var(--background-tertiary))] rounded" />
                <div className="h-3 w-48 bg-[rgb(var(--background-tertiary))] rounded" />
              </div>
              <div className="h-6 w-11 bg-[rgb(var(--background-tertiary))] rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// SETTINGS EMPTY STATE
// ============================================================================

export interface SettingsEmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function SettingsEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: SettingsEmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('text-center py-12', className)}
    >
      <div className="inline-flex p-4 rounded-full bg-[rgb(var(--background-tertiary))] mb-4">
        <Icon className="w-8 h-8 text-[rgb(var(--text-tertiary))]" />
      </div>
      <h3 className="text-lg font-medium text-[rgb(var(--text-primary))] mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-[rgb(var(--text-tertiary))] max-w-sm mx-auto">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </motion.div>
  )
}

// ============================================================================
// SAVE BAR — sticks to the bottom of the pane while a form has changes. The
// message says what saving does ("Everyone will see you as Asha Karki").
// ============================================================================

export interface UnsavedChangesBarProps {
  isDirty: boolean
  onReset: () => void
  onSave: () => void
  isSaving?: boolean
  message?: ReactNode
  /** e.g. "Save for all 6 schools". */
  saveLabel?: string
}

export function UnsavedChangesBar({ isDirty, onReset, onSave, isSaving = false, message, saveLabel }: UnsavedChangesBarProps) {
  const { t } = useTranslation('settings')
  if (!isDirty) return null
  return (
    <div
      role="region"
      aria-label={t('parts.saveBar.label')}
      className="sticky bottom-3 z-20 flex flex-wrap items-center gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] py-2.5 pl-4.5 pr-3 shadow-overlay"
    >
      <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-primary))]" aria-live="polite">
        {message ?? t('parts.saveBar.unsaved')}
      </span>
      <Button type="button" variant="outline" onClick={onReset} disabled={isSaving}>
        {t('parts.saveBar.discard')}
      </Button>
      <Button type="button" variant="primary" onClick={onSave} isLoading={isSaving}>
        {saveLabel ?? t('common.save')}
      </Button>
    </div>
  )
}

// ============================================================================
// SETTINGS FIELD ROW
// ============================================================================

export interface SettingsFieldRowProps {
  label: ReactNode
  description?: string
  children: ReactNode
  inline?: boolean
  className?: string
}

export function SettingsFieldRow({ label, description, children, inline, className }: SettingsFieldRowProps) {
  return (
    <div className={cn(
      'py-4 border-b border-[rgb(var(--border-tertiary))] last:border-b-0',
      inline && 'flex items-center justify-between gap-4',
      className
    )}>
      <div className={inline ? 'flex-1' : 'mb-2'}>
        <label className="text-sm font-medium text-[rgb(var(--text-primary))]">{label}</label>
        {description && (
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{description}</p>
        )}
      </div>
      <div className={inline ? '' : 'mt-2'}>
        {children}
      </div>
    </div>
  )
}

// ============================================================================
// PAGE FRAME — the breadcrumb names the page, so the heading is for screen
// readers; one lead line says what the page is for.
// ============================================================================

export interface SettingsFrameProps {
  title: string
  lead?: ReactNode
  /** `narrow` for single-column pages (Preferences, Sign-in & security). */
  width?: 'wide' | 'narrow'
  children: ReactNode
  className?: string
}

export function SettingsFrame({ title, lead, width = 'wide', children, className }: SettingsFrameProps) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full flex-col gap-4.5 px-4 pb-9 pt-6 sm:px-7',
        width === 'narrow' ? 'max-w-4xl' : 'max-w-6xl',
        className,
      )}
    >
      <h1 className="sr-only">{title}</h1>
      {lead && <p className="m-0 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{lead}</p>}
      {children}
    </div>
  )
}

// ============================================================================
// CARD + RAIL — the editable card on the left, a sticky summary on the right.
// One column below lg.
// ============================================================================

export function SettingsSplit({ children, rail, className }: { children: ReactNode; rail: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]', className)}>
      <div className="flex min-w-0 flex-col gap-4.5">{children}</div>
      <div className="flex flex-col gap-4.5 lg:sticky lg:top-3">{rail}</div>
    </div>
  )
}

/** A small caps label over a group of fields or lines. */
export function SettingsEyebrow({ children }: { children: ReactNode }) {
  return <span className="text-2xs font-semibold uppercase leading-4 tracking-wider text-[rgb(var(--text-tertiary))]">{children}</span>
}

/** A label and a value on one line, as in a rail. */
export function SettingsLine({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <span className="text-right text-[rgb(var(--text-primary))]">{children}</span>
    </div>
  )
}

// ============================================================================
// LINK ROW — a page to open from Settings home: glyph, name, one line, a
// quiet extra on the right.
// ============================================================================

export interface SettingsLinkRowProps {
  to: string
  icon: LucideIcon
  title: string
  description: string
  extra?: ReactNode
}

export function SettingsLinkRow({ to, icon: Icon, title, description, extra }: SettingsLinkRowProps) {
  return (
    <Link
      to={to}
      className="group grid min-h-14 grid-cols-[20px_minmax(0,1fr)_auto_16px] items-center gap-3.5 border-t border-[rgb(var(--border-secondary))] px-5.5 py-2 text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-primary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
    >
      <Icon className="h-5 w-5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      <span className="min-w-0">
        <b className="block text-sm font-semibold">{title}</b>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">{description}</span>
      </span>
      <span className="text-xs text-[rgb(var(--text-tertiary))]">{extra}</span>
      <ChevronRight
        className="h-4 w-4 text-[rgb(var(--text-tertiary))] transition-transform group-hover:translate-x-0.5 group-hover:text-[rgb(var(--text-primary))]"
        aria-hidden="true"
      />
    </Link>
  )
}

// ============================================================================
// WAITING ON THE BACKEND — the note beside a disabled control whose server
// side is not built yet. See lib/settings/pending-backend.ts.
// ============================================================================

export function WaitingOnBackend({ item, className }: { item: PendingBackendItem; className?: string }) {
  const { t } = useTranslation('settings')
  usePendingBackend(item)
  return (
    <span
      data-pending-backend={item}
      className={cn('inline-flex items-center gap-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))]', className)}
    >
      <Hourglass className="h-3.5 w-3.5" aria-hidden="true" />
      {t('parts.waitingOnBackend')}
    </span>
  )
}

// ============================================================================
// EXPORT ANIMATION VARIANTS
// ============================================================================

export { staggerChildren, fadeInUp, springTransition }
