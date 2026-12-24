/**
 * The Classes list's whole-page states, in one place so the FS-11 states can
 * replace them cleanly: loading, error, no access, and the empty list drawn
 * as its real columns with faint rows and the one step (A.shape).
 */
import type { ReactNode } from 'react'
import { Plus, Presentation } from 'lucide-react'
import { Button, EmptyState, ErrorState, NoAccess, Skeleton, SkeletonRows, SkeletonStatus, useHigLabels } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

/** The frame's loading shape: a faint line where the facts go, then the list's rows (A.sk + A.skRows), still. */
export function ClassesLoading({ phone }: { phone: boolean }) {
  const labels = useHigLabels()
  return (
    <SkeletonStatus label={labels.loading} className="flex flex-col gap-4">
      <span data-list-state="loading" className="contents">
        <Skeleton className="h-4 w-80 max-w-full" />
        <SkeletonRows rows={8} value={!phone} />
      </span>
    </SkeletonStatus>
  )
}

export function ClassesError({ onRetry }: { onRetry: () => void }) {
  const { t } = useAcademicsI18n()
  return <ErrorState title={t('classes.error')} description={t('common:states.error.body')} onRetry={onRetry} />
}

/** The server refused the read: who sees classes, and where to find a student instead. */
export function ClassesNoAccess() {
  const { t } = useAcademicsI18n()
  return <NoAccess title={t('classes.deny.what')} who={t('classes.deny.who')} />
}

export function ClassesEmpty({ columns, rows, onAdd, phone }: { columns: readonly string[]; rows: readonly string[]; onAdd?: () => void; phone?: boolean }) {
  const { t } = useAcademicsI18n()
  const grid = { gridTemplateColumns: `minmax(0,2fr) repeat(${columns.length - 1}, minmax(0,1fr))` }
  const cell = (children: ReactNode, k: number) => (
    <span key={k} className="min-w-0 truncate">
      {children}
    </span>
  )
  const block = (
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
  )
  // A phone shows the empty block alone, without the columns (the frame's A.shape on a phone).
  if (phone) return block
  return (
    <section aria-labelledby="classes-empty" className="overflow-hidden rounded-2xl bg-background-secondary shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <div aria-hidden="true">
        <div className="grid min-h-10 items-center gap-3 border-b-[0.5px] border-separator px-5 text-phone-footnote font-semibold leading-4.5 text-text-secondary" style={grid}>
          {columns.map(cell)}
        </div>
        {rows.map((r) => (
          <div key={r} className="grid min-h-13 items-center gap-3 border-b-[0.5px] border-separator px-5 text-phone-subhead text-text-secondary" style={grid}>
            {cell(r, 0)}
            {columns.slice(1).map((_, i) => cell(<span className="block h-2 w-3/5 rounded-full bg-background-tertiary" />, i + 1))}
          </div>
        ))}
      </div>
      {block}
    </section>
  )
}
