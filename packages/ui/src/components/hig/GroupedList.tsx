/**
 * GroupedList + ListRow — the inset grouped list of Settings, record details
 * and pickers (#717 spec §3.2). On a phone they take the phone experience's
 * values (#756 §3.3): radius 16, rows min 52 (56 with a subtitle or an
 * avatar), padding 8 / 14, a 0.5px hairline between rows, and a 30px
 * crayon icon chip when the row names its tone. Tablet and desktop keep the
 * shipped Settings values.
 */
import { useId, useState, type ElementType, type MouseEvent, type ReactNode } from 'react'
import { Check, ChevronRight, type LucideIcon } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { Monogram, initialsOf } from '../Monogram'
import { StatusBadge, type StatusTone } from '../StatusBadge'
import { IconChip } from './IconChip'
import type { CrayonHue } from './tones'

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
          className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))] phone-portrait:text-phone-footnote phone-portrait:text-[rgb(var(--text-secondary))]"
        >
          {header}
        </Heading>
      )}
      <ul
        className={cn(
          'm-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))] p-0 phone-portrait:divide-y-[0.5px]',
          variant === 'inset' && 'overflow-hidden rounded-xl phone-portrait:rounded-2xl',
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
        <p aria-hidden="true" className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))] phone-portrait:text-phone-footnote phone-portrait:text-[rgb(var(--text-secondary))]">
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
// RowInitials
// ---------------------------------------------------------------------------

/**
 * A person in a list row: renders `src` when provided, falling back to
 * initials when `src` is absent or fails to load. Upright on a phone it is
 * the 36px `--background-tertiary` circle with 13 / 700 initials (#756
 * §3.3, F9); elsewhere it keeps the 40px Avatar the rows had.
 */
export function RowInitials({ name, src, className }: { name: string; src?: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>()
  const sizeClass = 'h-10 w-10 flex-none rounded-full phone-portrait:h-9 phone-portrait:w-9'

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(src)}
        className={cn(sizeClass, 'bg-[rgb(var(--background-tertiary))] object-cover', className)}
      />
    )
  }

  return (
    <Monogram
      text={initialsOf(name) || '?'}
      className={cn(
        'grid place-items-center bg-[rgb(var(--background-tertiary))] text-base font-semibold text-[rgb(var(--text-secondary))]',
        sizeClass,
        'phone-portrait:text-phone-footnote phone-portrait:font-bold',
        className,
      )}
    />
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
  /** … in a crayon chip instead (30px, radius 8, white 16px icon at stroke 2.2): Needs you, setup groups. */
  iconTone?: CrayonHue
  /** … or an Avatar (initials or school photo) instead of the icon. */
  leading?: ReactNode
  /** … or the person's initials in the row's 36px circle (`RowInitials`), from their name. */
  initials?: string
  /** Live value preview at the trailing edge, e.g. "NPR · BS" or "3 pending". */
  value?: ReactNode
  /** Semantic status chip. Never colour without a word. */
  status?: { tone: StatusTone; label: string }
  /** A module's own status chip, in place of `status`, when its tones are the module's (exam stages). */
  badge?: ReactNode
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
  /**
   * Keep the title to one line, ending in an ellipsis: a sentence that sends
   * somewhere, as the Needs you rows. Off by default, so names wrap.
   */
  truncate?: boolean
  className?: string
}

export function ListRow({
  title,
  subtitle,
  icon: Icon,
  iconTone,
  leading,
  initials,
  value,
  status,
  badge,
  accessory,
  href,
  onPress,
  selected = false,
  destructive = false,
  disabled = false,
  disabledReason,
  control,
  truncate = false,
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
          'flex w-full min-w-0 flex-1 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] phone-portrait:px-3.5',
          subtitle || disabledReason ? 'min-h-15 phone-portrait:min-h-14' : leading || initials ? 'min-h-12 phone-portrait:min-h-14' : 'min-h-12 phone-portrait:min-h-13',
          disabled && 'cursor-not-allowed',
        )}
      >
        {Icon && iconTone ? (
          <IconChip icon={Icon} tone={iconTone} />
        ) : Icon ? (
          <span
            aria-hidden="true"
            className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
          >
            <Icon className="h-4.5 w-4.5" />
          </span>
        ) : leading ? (
          <span className="flex-none">{leading}</span>
        ) : (
          initials !== undefined && <RowInitials name={initials} />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block text-base leading-snug phone-portrait:text-phone-subhead',
              truncate && 'truncate',
              selected && 'font-semibold text-[rgb(var(--tint-ink))]',
              destructive && 'text-[rgb(var(--state-danger-fg))]',
            )}
          >
            {title}
          </span>
          {subtitle && <span className="block truncate text-sm text-[rgb(var(--text-secondary))] phone-portrait:text-phone-footnote phone-portrait:text-[rgb(var(--text-tertiary))]">{subtitle}</span>}
          {disabled && disabledReason && (
            <span className="block text-xs leading-snug text-[rgb(var(--text-tertiary))]">{disabledReason}</span>
          )}
        </span>
        {value !== undefined && value !== null && (
          <span className="flex-none text-sm text-[rgb(var(--text-secondary))]">{value}</span>
        )}
        {badge !== undefined && badge !== null && !status && <span className="flex-none">{badge}</span>}
        {status && (
          <StatusBadge tone={status.tone} size="sm" className="flex-none phone-portrait:rounded-full phone-portrait:px-2.25 phone-portrait:py-1 phone-portrait:font-semibold">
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
