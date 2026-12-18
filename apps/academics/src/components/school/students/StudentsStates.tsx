import type { ReactNode } from 'react'
import { AlertCircle, Lock, RefreshCw, Upload, Users, WifiOff } from 'lucide-react'
import { cn, focusRing } from '@edforge/ui'

const CARD = 'rounded-2xl bg-background-secondary'
const BTN = cn('inline-flex min-h-10 touch:min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold no-underline', focusRing)

export function StudentsEmpty({ columns, title, body, actions }: { columns: readonly string[]; title: string; body: string; actions?: { importLabel: string; importHref: string; admitLabel: string; admitHref: string } }) {
  return (
    <section aria-label={title} className={cn(CARD, 'overflow-hidden')} data-list-state="empty">
      <div aria-hidden="true" className="hidden grid-cols-[2fr_1fr_1fr_1fr] gap-6 border-b border-separator px-5 py-3 text-sm font-semibold text-text-primary sm:grid">
        {columns.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div aria-hidden="true" className="hidden sm:block">
        {[0.6, 0.45, 0.52].map((w, i) => (
          <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-6 border-b border-separator px-5 py-5">
            <span className="block h-2.5 rounded-full bg-background-tertiary" style={{ width: `${w * 100}%` }} />
            {columns.slice(1).map((c) => (
              <span key={c} className="block h-2.5 w-1/2 rounded-full bg-background-tertiary" />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
        <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full bg-background-tertiary text-text-secondary">
          <Users className="h-7 w-7" />
        </span>
        <h2 className="m-0 mt-1 font-display text-lg font-bold text-text-primary">{title}</h2>
        <p className="m-0 max-w-sm text-sm text-text-secondary">{body}</p>
        {actions && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <a href={actions.importHref} className={cn(BTN, 'bg-tint text-on-tint')}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {actions.importLabel}
            </a>
            <a href={actions.admitHref} className={cn(BTN, 'text-tint-ink hover:bg-tint-soft')}>
              {actions.admitLabel}
            </a>
          </div>
        )}
      </div>
    </section>
  )
}

export function StudentsError({ title, body, retryLabel, onRetry, offline }: { title: string; body: string; retryLabel: string; onRetry: () => void; offline?: boolean }) {
  const Icon = offline ? WifiOff : AlertCircle
  return (
    <div role="alert" className={cn(CARD, 'flex max-w-xl gap-3 p-5')}>
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-state-danger-bg text-state-danger-fg">
        <Icon className="h-4 w-4" />
      </span>
      <div className="flex min-w-0 flex-col items-start gap-1">
        <h2 className="m-0 text-base font-semibold text-text-primary">{title}</h2>
        <p className="m-0 text-sm text-text-secondary">{body}</p>
        <button type="button" onClick={onRetry} className={cn(BTN, 'mt-2 bg-background-tertiary text-text-primary')}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {retryLabel}
        </button>
      </div>
    </div>
  )
}

export function StudentsNoAccess({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className={cn(CARD, 'mx-auto flex max-w-md flex-col items-center gap-2 px-6 py-10 text-center')} data-list-state="denied">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-background-tertiary text-text-secondary">
        <Lock className="h-6 w-6" />
      </span>
      <h2 className="m-0 mt-1 text-lg font-semibold text-text-primary">{title}</h2>
      <p className="m-0 text-sm text-text-secondary">{body}</p>
      {action}
    </div>
  )
}

export function OfflineLine({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3 text-sm text-text-primary">
      <WifiOff className="h-4 w-4 flex-none text-text-secondary" aria-hidden="true" />
      {children}
    </div>
  )
}
