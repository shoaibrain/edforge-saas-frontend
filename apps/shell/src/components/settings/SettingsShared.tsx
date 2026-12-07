/**
 * Settings Shared Components
 * 
 * Reusable components for the Settings module with fluid animations
 * and consistent styling across all settings pages.
 */

import { useId, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Hourglass, type LucideIcon } from 'lucide-react'
import { Button, MobilePageFrame, PageHero, useIsPhone, type MobilePageBack } from '@edforge/ui'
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
        <div className="flex flex-wrap items-start gap-3 px-5.5 pt-4.5 phone:px-4">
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
        <div className={cn('flex flex-col gap-4 px-5.5 pb-5 pt-4 phone:px-4', bodyClassName)}>{children}</div>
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
        // Phones stack the control under its label, so nothing squeezes beside the text.
        stacked ? 'grid-cols-1 gap-2.5' : 'grid-cols-[minmax(0,1fr)_auto] phone:grid-cols-1 phone:gap-2.5',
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
        <span className={cn('flex flex-wrap items-center gap-2.5 text-sm font-semibold', !stacked && 'justify-end phone:justify-start')}>{action}</span>
      )}
    </div>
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
      // Sticky inside the content pane, which ends above the phone tab bar; the safe-area
      // term keeps it clear of the home indicator where there is no bottom bar (landscape).
      className="sticky bottom-[calc(0.75rem+var(--safe-bottom))] z-20 flex flex-wrap items-center gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] py-2.5 pl-4.5 pr-3 shadow-overlay phone:bottom-[calc(0.5rem+var(--safe-bottom))] phone:px-3"
    >
      <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-primary))] phone:basis-full" aria-live="polite">
        {message ?? t('parts.saveBar.unsaved')}
      </span>
      <Button type="button" variant="outline" onClick={onReset} disabled={isSaving} className="phone:flex-1">
        {t('parts.saveBar.discard')}
      </Button>
      <Button type="button" variant="primary" onClick={onSave} isLoading={isSaving} className="phone:flex-1">
        {saveLabel ?? t('common.save')}
      </Button>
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
  /**
   * On a phone, the page is a pushed screen with this back and no module
   * switch: a setup page the account sheet opens (#760, spike Y-5), whose
   * back reads "‹ Account" on that trip (`useAccountBack`).
   */
  back?: MobilePageBack
  children: ReactNode
  className?: string
}

export function SettingsFrame({ title, lead, width = 'wide', back, children, className }: SettingsFrameProps) {
  const phone = useIsPhone()
  const leadLine = lead && <p className="m-0 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{lead}</p>
  if (back && phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back}>
        {leadLine}
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <div
      className={cn(
        'mx-auto flex w-full flex-col gap-4.5 px-4 pb-9 pt-6 sm:px-7 phone:gap-4 phone:px-4 phone:pt-3',
        width === 'narrow' ? 'max-w-4xl' : 'max-w-6xl',
        className,
      )}
    >
      {phone ? <h1 className="sr-only">{title}</h1> : <PageHero variant="page" title={title} className="pb-0 md:pb-0" />}
      {leadLine}
      {children}
    </div>
  )
}

/** A page of SettingsFrame loading: its skeleton, or with `back` on a phone the pushed screen's. */
export function SettingsFrameSkeleton({ title, back }: { title: string; back?: MobilePageBack }) {
  const phone = useIsPhone()
  if (back && phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back} state="loading">
        {null}
      </MobilePageFrame>
    )
  }
  return <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />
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
