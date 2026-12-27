import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '../../utils'

type InlineAlertVariant = 'info' | 'success' | 'warning' | 'danger' | 'neutral'

const iconByVariant = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
  neutral: null,
} satisfies Record<InlineAlertVariant, typeof Info | null>

const classByVariant = {
  // The kit's neutral banner (.banner.neutral), as on the offline student list: no line, the
  // tertiary ground, primary text, 12px 14px inside, 12px corners. It takes its icon from the caller.
  neutral:
    'gap-3 rounded-[var(--radius-md)] border-0 bg-[rgb(var(--background-tertiary))] px-3.5 py-3 leading-5 text-[rgb(var(--text-primary))]',
  info: 'border-[rgb(var(--state-info-border)/0.40)] bg-[rgb(var(--state-info-bg)/0.45)] text-[rgb(var(--state-info-fg))]',
  success:
    'border-[rgb(var(--state-success-border)/0.40)] bg-[rgb(var(--state-success-bg)/0.45)] text-[rgb(var(--state-success-fg))]',
  warning:
    'border-[rgb(var(--state-warning-border)/0.45)] bg-[rgb(var(--state-warning-bg)/0.50)] text-[rgb(var(--state-warning-fg))]',
  danger:
    'border-[rgb(var(--state-danger-border)/0.45)] bg-[rgb(var(--state-danger-bg)/0.45)] text-[rgb(var(--state-danger-fg))]',
} satisfies Record<InlineAlertVariant, string>

export interface InlineAlertProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  variant?: InlineAlertVariant
  title?: ReactNode
  icon?: ReactNode
}

export const InlineAlert = forwardRef<HTMLDivElement, InlineAlertProps>(
  ({ className, variant = 'info', title, icon, children, ...props }, ref) => {
    const Icon = icon ? null : iconByVariant[variant]
    const lead = icon ?? (Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null)

    return (
      <div
        ref={ref}
        role={variant === 'danger' ? 'alert' : 'status'}
        className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-sm', classByVariant[variant], className)}
        {...props}
      >
        {lead ? (
          <span className={cn('shrink-0', variant === 'neutral' ? 'mt-px flex [&_svg]:size-[18px] [&_svg]:stroke-[1.75]' : 'mt-0.5')}>{lead}</span>
        ) : null}
        <span className="min-w-0 flex-1">
          {title ? <span className="block font-semibold">{title}</span> : null}
          {children ? <span className={cn('block', title && 'mt-0.5')}>{children}</span> : null}
        </span>
      </div>
    )
  }
)

InlineAlert.displayName = 'InlineAlert'

export type { InlineAlertVariant }
