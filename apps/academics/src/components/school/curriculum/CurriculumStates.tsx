/**
 * Curriculum's whole-page states, in one place so the FS-11 states can
 * replace them cleanly: loading, error, offline, no access, and the empty
 * list drawn as its real columns with faint rows and the one step (A.shape).
 */
import type { ReactNode } from 'react'
import { BookOpen, ChevronLeft, CircleAlert, Lock, Plus, RefreshCw, WifiOff } from 'lucide-react'
import { Button, EmptyState, ListState, Skeleton, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

export function CurriculumLoading({ phone }: { phone: boolean }) {
  return <ListState state="loading" layout={phone ? 'phone' : 'desktop'} rows={6} />
}

export function CurriculumError({ onRetry }: { onRetry: () => void }) {
  const { t } = useAcademicsI18n()
  return (
    <div role="alert" className="flex max-w-160 gap-4 rounded-2xl bg-background-secondary p-5 shadow-raised">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-state-danger-bg text-state-danger-fg" aria-hidden="true">
        <CircleAlert className="h-4.5 w-4.5" />
      </span>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <h2 className="m-0 text-base font-semibold leading-6 text-text-primary">{t('curriculum.error')}</h2>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{t('curriculum.errorBody')}</p>
        <Button variant="secondary" className="mt-2" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t('curriculum.retry')}
        </Button>
      </div>
    </div>
  )
}

export function CurriculumOffline({ time }: { time: string | null }) {
  const { t } = useAcademicsI18n()
  return (
    <div role="status" className="flex items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3 text-sm leading-5 text-text-primary">
      <WifiOff className="h-4 w-4 flex-none" aria-hidden="true" />
      {time ? t('curriculum.offline', { time }) : t('curriculum.offlineNoTime')}
    </div>
  )
}

export function CurriculumDenied() {
  const { t } = useAcademicsI18n()
  return (
    <EmptyState
      size="page"
      icon={<Lock className="h-7 w-7" aria-hidden="true" />}
      title={t('curriculum.deny.what')}
      description={t('curriculum.deny.who')}
      action={
        <a href="/" className={cn('inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-tint-ink no-underline', focusRing)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('curriculum.backToToday')}
        </a>
      }
    />
  )
}

export function CurriculumEmpty({ phone, title, onAdd }: { phone: boolean; title: string; onAdd?: () => void }) {
  const { t } = useAcademicsI18n()
  const columns = [t('curriculum.col.course'), t('curriculum.col.grade'), t('curriculum.col.periods'), t('curriculum.col.teacher')]
  const leads = [t('curriculum.empty.lead1'), t('curriculum.empty.lead2'), t('curriculum.empty.lead3')]
  const grid = { gridTemplateColumns: `minmax(0,2fr) repeat(${columns.length - 1}, minmax(0,1fr))` }
  const cell = (children: ReactNode, k: number) => (
    <span key={k} className="min-w-0 truncate">
      {children}
    </span>
  )
  const empty = (
    <EmptyState
      size="card"
      icon={<BookOpen className="h-7 w-7" aria-hidden="true" />}
      title={<span id="curriculum-empty">{title}</span>}
      description={t('curriculum.empty.body')}
      action={
        onAdd ? (
          <Button onClick={onAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('curriculum.addCourse')}
          </Button>
        ) : undefined
      }
    />
  )
  if (phone) return empty
  return (
    <section aria-labelledby="curriculum-empty" className="overflow-hidden rounded-2xl bg-background-secondary shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <div aria-hidden="true">
        <div className="grid min-h-11 items-center gap-4 border-b-[0.5px] border-separator px-5 text-phone-footnote font-semibold leading-4.5 text-text-secondary" style={grid}>
          {columns.map(cell)}
        </div>
        {leads.map((r) => (
          <div key={r} className="grid min-h-13 items-center gap-4 border-b-[0.5px] border-separator px-5 text-phone-subhead text-text-secondary" style={grid}>
            {cell(r, 0)}
            {columns.slice(1).map((_, i) => cell(<Skeleton className="h-2.5 w-3/5 rounded-full" />, i + 1))}
          </div>
        ))}
      </div>
      {empty}
    </section>
  )
}
