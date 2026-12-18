/**
 * The result sheet's body (AC-13, `exams/results.html`, sheet S-5): the
 * facts line, the published notice, and the ledger on the table kit with
 * the report card beside it on a wide screen. Before the results are built
 * it says why there is nothing yet; with no cards it draws the ledger's
 * shape and "No marks are in yet".
 */
import { useCallback, useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Award, CircleCheck, Loader2 } from 'lucide-react'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { localDigits } from '@edforge/date-utils'
import { Button, DataTable, EmptyState, InlineAlert, Skeleton, TableBeside, listQueryKey, useBreakpoint, useListSelection, useMediaQuery, useTableUrlState, type ListSearch } from '@edforge/ui'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { presetRows, resultFacts, type ResultRow } from '../../../lib/exams/result-sheet'
import { useBackendPending } from '../../../lib/backend-pending'
import { useAcademicsI18n } from '../../../lib/i18n'
import { openReportCardPrint } from '../ReportCardPrint'
import { RemarkEditor } from './RemarkEditor'
import { ReportCardPaper } from './ReportCardPaper'
import { resultsSheet } from './results-sheet'

export interface ResultSheetProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  rows: readonly ResultRow[] | null
  loading: boolean
  school: string
  /** May write the class teacher's remark on a draft card. */
  canRemark: boolean
  /** May ask for the results to be built again after a failure. */
  canRetry: boolean
}

export function ResultSheet({ ctx, exam, rows, loading, school, canRemark, canRetry }: ResultSheetProps) {
  const pending = useBackendPending()
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.results.${key}`, o)
  const num = useCallback((n: number, d?: number) => (d === undefined ? formatNumber(n) : localDigits(n.toFixed(d), ctx.lang)), [formatNumber, ctx.lang])
  const navigate = useNavigate()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const breakpoint = useBreakpoint()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const all = useMemo(() => rows ?? [], [rows])

  const print = useCallback(
    (cards: readonly ResultCardResponseDto[]) => {
      if (cards.length && !openReportCardPrint(cards, exam, school)) toast.error(t('examModule.page.printBlocked'))
    },
    [exam, school, t],
  )
  const grades = useMemo(
    () => [...new Set(all.map((r) => r.grade).filter(Boolean))].sort((a, b) => ctx.gradeOrder.indexOf(a) - ctx.gradeOrder.indexOf(b)).map((g) => ({ value: g, label: ctx.gradeLabel(g) })),
    [all, ctx],
  )
  const incomplete = all.filter((r) => r.missing.length > 0).length
  const sheet = useMemo(() => resultsSheet({ t, num, grades, incomplete, onPrint: (r) => print(r.map((x) => x.card)) }), [t, num, grades, incomplete, print])
  const go = useCallback((next: ListSearch) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }), [navigate])
  const url = useTableUrlState(raw, go, sheet)
  const q = url.query.q?.trim().toLowerCase()
  const grade = url.filter('grade')
  const narrowed = useMemo(() => all.filter((r) => (!grade || r.grade === grade) && (!q || r.name.toLowerCase().includes(q))), [all, grade, q])
  const shown = useMemo(() => presetRows(narrowed, url.preset), [narrowed, url.preset])
  const counts = useMemo(
    () => ({ '': narrowed.length, failed: presetRows(narrowed, 'failed').length, top: presetRows(narrowed, 'top').length, incomplete: presetRows(narrowed, 'incomplete').length }),
    [narrowed],
  )
  const selection = useListSelection({ pageIds: shown.map(sheet.rowId), total: shown.length, resetKey: JSON.stringify(listQueryKey(url.query)) })

  if (exam.status !== 'closed' && exam.status !== 'published') return <EmptyState icon={<Award className="h-6 w-6" aria-hidden="true" />} title={t('examModule.cards.none.title')} description={t('examModule.cards.none.body')} />
  if (exam.resultGenerationStatus === 'failed')
    return (
      <InlineAlert variant="danger" role="alert" title={t('examModule.cards.failed.title')}>
        <p className="m-0">{t('examModule.cards.failed.body')}</p>
        {canRetry && (
          <Button size="sm" className="mt-2 rounded-full" onClick={() => pending('rebuildResults', ['POST /academics/exams/:id/results/regenerate (B4)'], { everyClick: true })}>
            {t('examModule.cards.failed.retry')}
          </Button>
        )}
      </InlineAlert>
    )
  if (exam.resultGenerationStatus !== 'generated')
    return <EmptyState icon={<Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />} title={<span role="status">{t('examModule.cards.pending.title')}</span>} description={t('examModule.cards.pending.body')} />
  if (loading || !rows) return <ResultsLoading />
  if (rows.length === 0) return <ResultsEmpty columns={[sheet.lead.label, ...sheet.columns.map((c) => c.label)]} />

  const wide = breakpoint === 'desktop' && !touch
  const rawOpen = typeof raw.open === 'string' ? raw.open : undefined
  const openId = rawOpen === 'none' ? undefined : (rawOpen ?? (wide ? shown[0]?.id : undefined))
  const openRow = openId ? all.find((r) => r.id === openId) : undefined
  const facts = resultFacts(narrowed)
  const published = exam.status === 'published'
  const families = all.filter((r) => r.card.status === 'published').length
  const b = (n: number): ReactNode => <b className="font-semibold text-text-primary">{num(n)}</b>
  const paper = (r: ResultRow, onClose?: () => void) => (
    <ReportCardPaper
      card={r.card}
      school={school}
      exam={exam.examName}
      grade={ctx.gradeLabel(r.grade)}
      missing={r.missing}
      num={num}
      t={t}
      onPrint={() => print([r.card])}
      onClose={onClose}
      remark={canRemark && r.card.status === 'draft' ? <RemarkEditor key={r.id} card={r.card} t={t} /> : undefined}
    />
  )
  const close = () => go({ open: 'none' } as ListSearch)

  return (
    <div className="flex flex-col gap-4">
      {published && (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-background-tertiary px-4 py-3 text-sm leading-5 text-text-primary">
          <CircleCheck className="h-4 w-4 flex-none" aria-hidden="true" />
          {k('published', { count: families, value: num(families) })}
        </div>
      )}
      <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
        {b(facts.students)} {k('facts.students', { count: facts.students })} · {k('facts.marks', { in: num(facts.marksIn), due: num(facts.marksDue) })}
        {facts.missing.map((m) => (
          <span key={m.subject}>
            {' · '}
            {k('facts.missing', { subject: m.subject, count: m.students, value: num(m.students) })}
          </span>
        ))}
      </p>
      <TableBeside kind="quick" side={openRow && breakpoint !== 'phone' ? paper(openRow, wide ? undefined : close) : undefined} pushed={openRow ? paper(openRow, close) : undefined}>
        <DataTable
          sheet={sheet}
          rows={shown}
          url={url}
          counts={counts}
          total={all.length}
          matching={shown.length}
          selection={selection}
          openId={openId}
          onOpen={(r) => (r ? go({ open: r.id === openId && !wide ? 'none' : r.id } as ListSearch) : close())}
          state={shown.length === 0 ? 'filtered' : null}
        />
      </TableBeside>
    </div>
  )
}

function ResultsLoading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Skeleton className="h-5 w-80 rounded-full" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  )
}

function ResultsEmpty({ columns }: { columns: readonly string[] }) {
  const { t } = useAcademicsI18n()
  const grid = { gridTemplateColumns: `minmax(0,2fr) repeat(${columns.length - 1}, minmax(0,1fr))` }
  return (
    <section aria-labelledby="results-empty" className="overflow-hidden rounded-2xl bg-background-secondary shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <div aria-hidden="true">
        <div className="grid min-h-10 items-center gap-3 border-b-[0.5px] border-separator px-5 text-phone-footnote font-semibold leading-4.5 text-text-secondary" style={grid}>
          {columns.map((c) => (
            <span key={c} className="min-w-0 truncate">{c}</span>
          ))}
        </div>
        {[0, 1, 2].map((r) => (
          <div key={r} className="grid min-h-13 items-center gap-3 border-b-[0.5px] border-separator px-5" style={grid}>
            {columns.map((c) => (
              <Skeleton key={c} className="h-2 w-3/5 rounded-full" />
            ))}
          </div>
        ))}
      </div>
      <EmptyState size="card" icon={<Award className="h-7 w-7" aria-hidden="true" />} title={<span id="results-empty">{t('examModule.results.empty.title')}</span>} description={t('examModule.results.empty.body')} />
    </section>
  )
}
