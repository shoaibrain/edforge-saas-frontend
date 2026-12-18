/**
 * The Classes list's whole-page states, in one place so the FS-11 states can
 * replace them cleanly: loading, error, no access, and the empty list drawn
 * as its real columns with faint rows and the one step (A.shape).
 */
import type { ReactNode } from 'react'
import { ChevronLeft, CircleAlert, Lock, Plus, Presentation, RefreshCw } from 'lucide-react'
import { Button, EmptyState, ListState, Skeleton, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

export function ClassesLoading({ phone }: { phone: boolean }) {
  return <ListState state="loading" layout={phone ? 'phone' : 'desktop'} rows={8} />
}

export function ClassesError({ onRetry }: { onRetry: () => void }) {
  const { t } = useAcademicsI18n()
  return (
    <div role="alert" className="flex max-w-160 gap-4 rounded-2xl bg-background-secondary p-5 shadow-raised">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-state-danger-bg text-state-danger-fg" aria-hidden="true">
        <CircleAlert className="h-4.5 w-4.5" />
      </span>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <h2 className="m-0 text-base font-semibold leading-6 text-text-primary">{t('classes.error')}</h2>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{t('classes.errorBody')}</p>
        <Button variant="secondary" className="mt-2" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t('classes.retry')}
        </Button>
      </div>
    </div>
  )
}

export function ClassesDenied() {
  const { t } = useAcademicsI18n()
  return (
    <EmptyState
      size="page"
      icon={<Lock className="h-7 w-7" aria-hidden="true" />}
      title={t('classes.deny.what')}
      description={t('classes.deny.who')}
      action={
        <a href="/" className={cn('inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-tint-ink no-underline', focusRing)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('classes.backToToday')}
        </a>
      }
    />
  )
}

export function ClassesEmpty({ columns, rows, onAdd }: { columns: readonly string[]; rows: readonly string[]; onAdd?: () => void }) {
  const { t } = useAcademicsI18n()
  const grid = { gridTemplateColumns: `minmax(0,2fr) repeat(${columns.length - 1}, minmax(0,1fr))` }
  const cell = (children: ReactNode, k: number) => (
    <span key={k} className="min-w-0 truncate">
      {children}
    </span>
  )
  return (
    <section aria-labelledby="classes-empty" className="overflow-hidden rounded-2xl bg-background-secondary shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <div aria-hidden="true">
        <div className="grid min-h-10 items-center gap-3 border-b-[0.5px] border-separator px-5 text-phone-footnote font-semibold leading-4.5 text-text-secondary" style={grid}>
          {columns.map(cell)}
        </div>
        {rows.map((r) => (
          <div key={r} className="grid min-h-13 items-center gap-3 border-b-[0.5px] border-separator px-5 text-phone-subhead text-text-secondary" style={grid}>
            {cell(r, 0)}
            {columns.slice(1).map((_, i) => cell(<Skeleton className="h-2 w-3/5 rounded-full" />, i + 1))}
          </div>
        ))}
      </div>
      <EmptyState
        size="card"
        icon={<Presentation className="h-7 w-7" aria-hidden="true" />}
        title={<span id="classes-empty">{t('classes.empty.title')}</span>}
        description={t('classes.empty.body')}
        action={
          onAdd ? (
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('classes.empty.action')}
            </Button>
          ) : undefined
        }
      />
    </section>
  )
}
