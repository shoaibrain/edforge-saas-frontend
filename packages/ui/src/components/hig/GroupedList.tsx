/**
 * GroupedList + ListRow — the inset grouped list of Settings, record details
 * and pickers (#717 spec §3.2). Values match the shipped Settings root so
 * module lists and Settings read as one app.
 */
import { useId, type ElementType, type MouseEvent, type ReactNode } from 'react'
import { Check, ChevronRight, type LucideIcon } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { StatusBadge, type StatusTone } from '../StatusBadge'

// ---------------------------------------------------------------------------
// GroupedList
// ---------------------------------------------------------------------------

export interface GroupedListProps {
  /** Section header (12px, uppercase in Latin script, tertiary). Omit for an unlabelled group. */
  header?: ReactNode
  /** What this group controls and who it affects (12px, tertiary). */
  footer?: ReactNode
  /** `inset` (default): rounded card on the page. `plain`: full-bleed rows, for sheets. */
  variant?: 'inset' | 'plain'
  /** Heading level of `header`. @default 2 */
  headingLevel?: 2 | 3
  /** Accessible name when there is no visible header. */
  'aria-label'?: string
  className?: string
  /** `ListRow` / `MobileCardRow` elements (each renders its own `<li>`). */
  children: ReactNode
}

export function GroupedList({
  header,
  footer,
  variant = 'inset',
  headingLevel = 2,
  'aria-label': ariaLabel,
  className,
  children,
}: GroupedListProps) {
  const headingId = useId()
  const Heading: ElementType = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <section
      aria-labelledby={header ? headingId : undefined}
      aria-label={header ? undefined : ariaLabel}
      className={cn('flex flex-col', className)}
    >
      {header && (
        <Heading
          id={headingId}
          className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]"
        >
          {header}
        </Heading>
      )}
      <ul
        className={cn(
          'm-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))] p-0',
          variant === 'inset' && 'overflow-hidden rounded-xl',
        )}
      >
        {children}
      </ul>
      {footer && <p className="m-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{footer}</p>}
    </section>
  )
}

export interface GroupedListSkeletonProps {
  header?: ReactNode
  /** Announced while the rows are on the way. */
  label: string
  /** @default 2 */
  rows?: number
  className?: string
}

/** The group's shape while every source it lists from is still answering, so it renders once (L-10). */
export function GroupedListSkeleton({ header, label, rows = 2, className }: GroupedListSkeletonProps) {
  return (
    <div role="status" aria-label={label} className={cn('flex flex-col', className)}>
      {header && (
        <p aria-hidden="true" className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
          {header}
        </p>
      )}
      <div aria-hidden="true" className="flex animate-pulse flex-col divide-y divide-[rgb(var(--border-primary)/0.15)] overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex min-h-11 items-center gap-3 px-4 py-3">
            <span className="h-4 flex-1 rounded-md bg-[rgb(var(--track))]" />
            <span className="h-4 w-10 rounded-md bg-[rgb(var(--track))]" />
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared row shell: a link when `href` is set (onPress intercepts for client
// routing), a button with only `onPress`, plain otherwise.
// ---------------------------------------------------------------------------

export interface PressableProps {
  href?: string
  onPress?: () => void
  disabled?: boolean
  className: string
  children: ReactNode
  'aria-current'?: 'page' | 'true'
}

export function Pressable({ href, onPress, disabled, className, children, ...aria }: PressableProps) {
  const interactive = !disabled && (href !== undefined || onPress !== undefined)
  const cls = cn(className, interactive && cn('cursor-pointer active:bg-[rgb(var(--background-tertiary))]', focusRingInset))
  if (interactive && href !== undefined) {
    const onClick = onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
          e.preventDefault()
          onPress()
        }
      : undefined
    return (
      <a href={href} onClick={onClick} className={cn(cls, 'no-underline')} {...aria}>
        {children}
      </a>
    )
  }
  if (interactive) {
    return (
      <button type="button" onClick={onPress} className={cn(cls, 'border-0 bg-transparent text-left font-[inherit]')} {...aria}>
        {children}
      </button>
    )
  }
  return (
    <div className={cls} aria-disabled={disabled || undefined}>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ListRow
// ---------------------------------------------------------------------------

export interface ListRowProps {
  /** 16px, primary. Wraps to two lines; a name never truncates. */
  title: ReactNode
  /** 14px, secondary, one line. */
  subtitle?: ReactNode
  /** A monochrome lucide icon in the 32px neutral tile … */
  icon?: LucideIcon
  /** … or an Avatar (initials or school photo) instead of the icon. */
  leading?: ReactNode
  /** Live value preview at the trailing edge, e.g. "NPR · BS" or "3 pending". */
  value?: ReactNode
  /** Semantic status chip. Never colour without a word. */
  status?: { tone: StatusTone; label: string }
  /** Defaults to `chevron` when href/onPress is set, otherwise `none`. */
  accessory?: 'chevron' | 'check' | 'none'
  href?: string
  onPress?: () => void
  /** Selected: check accessory, title in --tint-ink. */
  selected?: boolean
  /** Danger text and no chevron, for "Remove from class" and the like. */
  destructive?: boolean
  disabled?: boolean
  /** Why it is disabled, shown under the title. */
  disabledReason?: ReactNode
  /** A Switch or StatusChoice. The row itself is then not tappable. */
  control?: ReactNode
  className?: string
}

export function ListRow({
  title,
  subtitle,
  icon: Icon,
  leading,
  value,
  status,
  accessory,
  href,
  onPress,
  selected = false,
  destructive = false,
  disabled = false,
  disabledReason,
  control,
  className,
}: ListRowProps) {
  const pressable = !control && (href !== undefined || onPress !== undefined)
  const shown = accessory ?? (selected ? 'check' : pressable && !destructive ? 'chevron' : 'none')

  return (
    <li className={cn('flex items-center', disabled && 'opacity-50', className)}>
      <Pressable
        href={control ? undefined : href}
        onPress={control ? undefined : onPress}
        disabled={disabled}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'flex w-full min-w-0 flex-1 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))]',
          subtitle || disabledReason ? 'min-h-15' : 'min-h-12',
          disabled && 'cursor-not-allowed',
        )}
      >
        {Icon ? (
          <span
            aria-hidden="true"
            className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
          >
            <Icon className="h-4.5 w-4.5" />
          </span>
        ) : (
          leading && <span className="flex-none">{leading}</span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block text-base leading-snug',
              selected && 'font-semibold text-[rgb(var(--tint-ink))]',
              destructive && 'text-[rgb(var(--state-danger-fg))]',
            )}
          >
            {title}
          </span>
          {subtitle && <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{subtitle}</span>}
          {disabled && disabledReason && (
            <span className="block text-xs leading-snug text-[rgb(var(--text-tertiary))]">{disabledReason}</span>
          )}
        </span>
        {value !== undefined && value !== null && (
          <span className="flex-none text-sm text-[rgb(var(--text-secondary))]">{value}</span>
        )}
        {status && (
          <StatusBadge tone={status.tone} size="sm" className="flex-none">
            {status.label}
          </StatusBadge>
        )}
        {shown === 'chevron' && (
          <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
        )}
        {shown === 'check' && <Check aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--tint-ink))]" />}
      </Pressable>
      {control && <span className="flex-none pe-3">{control}</span>}
    </li>
  )
}
