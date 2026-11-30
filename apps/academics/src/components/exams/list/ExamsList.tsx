/**
 * The exams table (Main.dc.html `fx-table`): checkbox · Exam (name, type ·
 * term, "no subjects yet" on empty drafts, a red note for flags) · Grades ·
 * Dates (BS line, AD beneath, ends today / in n days) · Status. Rows open the
 * quick look by click or Enter. The Marks column waits for B22.
 */
import { Fragment, type KeyboardEvent } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { Pager, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import { ExamStatusChip } from '../ExamStatusChip'
import { examDateLines, whenNote } from '../../../lib/exams/dates'
import { groupByGrade, termOf, type FlagKind } from '../../../lib/exams/list-view'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ExamsContext } from '../../../hooks/useExamsContext'

export interface ExamsListProps {
  ctx: ExamsContext
  rows: readonly ExamResponseDto[]
  grouped: boolean
  flagsOf: ReadonlyMap<string, FlagKind[]>
  draftsWithoutPapers: ReadonlySet<string>
  readyCards: ReadonlyMap<string, { drafts: number; capped: boolean } | undefined>
  selectedId?: string
  onOpen: (exam: ExamResponseDto) => void
  selectable: boolean
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  page: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  emptyText: string
  onClear?: () => void
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function ExamsList(p: ExamsListProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const total = p.rows.length
  const pages = Math.max(1, Math.ceil(total / p.size))
  const page = Math.min(p.page, pages)
  const shown = p.rows.slice((page - 1) * p.size, page * p.size)
  const cols = p.selectable ? 5 : 4

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, exam: ExamResponseDto) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(exam)
    }
  }

  const note = (e: ExamResponseDto) => {
    const f = p.flagsOf.get(e.examId) ?? []
    if (f.includes('failed')) return e.resultGenerationStatus === 'failed' ? k('table.noteFailed') : k('table.noteStopped')
    if (f.includes('ready')) {
      const c = p.readyCards.get(e.examId)
      return c ? (c.capped ? k('table.noteReadyCapped', { count: c.drafts }) : k('table.noteReady', { count: c.drafts })) : k('table.noteReadyUncounted')
    }
    return ''
  }

  const row = (e: ExamResponseDto, key: string) => {
    const term = termOf(e, p.ctx.terms)
    const dates = examDateLines(e.startDate, e.endDate, p.ctx.calendar, p.ctx.lang)
    const when = whenNote(e, p.ctx.today)
    const flagNote = note(e)
    const sel = p.selected.has(e.examId)
    return (
      <TableRow
        key={key}
        tabIndex={0}
        aria-selected={p.selectedId === e.examId || undefined}
        aria-label={k('table.rowAria', { name: e.examName, status: t(`examModule.status.${e.status}`) })}
        onClick={() => p.onOpen(e)}
        onKeyDown={(ev) => onKey(ev, e)}
        className={cn(
          'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
          sel && 'bg-[rgb(var(--tint-soft)/0.3)]',
          p.selectedId === e.examId && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
        )}
      >
        {p.selectable && (
          <TableCell className={cn(TD, 'pr-0')} onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}>
            <Checkbox size="sm" checked={sel} onChange={() => p.onToggle(e.examId)} aria-label={k('selection.selectRow', { name: e.examName })} />
          </TableCell>
        )}
        <TableCell className={TD}>
          <span className="block font-semibold text-[rgb(var(--text-primary))]">{e.examName}</span>
          <span className="block text-xs text-[rgb(var(--text-secondary))]">
            {t(`examModule.types.${e.examType}`)}
            {term && ` · ${term.name}`}
            {e.status === 'draft' && p.draftsWithoutPapers.has(e.examId) && ` · ${k('table.noSubjects')}`}
          </span>
          {flagNote && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{flagNote}</span>}
        </TableCell>
        <TableCell className={TD}>
          <span className="flex flex-wrap gap-1">
            {(e.gradeLevels ?? []).length === 0 ? (
              <span className="rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs text-[rgb(var(--text-secondary))]">{k('table.allGradesOld')}</span>
            ) : (
              (e.gradeLevels ?? []).map((g) => (
                <span key={g} className="rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs font-semibold text-[rgb(var(--text-secondary))]">
                  {g}
                </span>
              ))
            )}
          </span>
        </TableCell>
        <TableCell className={TD}>
          <span className="block whitespace-nowrap text-[rgb(var(--text-primary))]">{dates.primary}</span>
          {dates.secondary && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{dates.secondary}</span>}
          {when && (
            <span className={cn('block text-xs font-bold', when.kind === 'endsToday' || when.kind === 'ended' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--tint-ink))]')}>
              {when.kind === 'endsToday' ? k('table.endsToday') : when.kind === 'ended' ? k('table.ended', { count: when.days }) : when.kind === 'startsToday' ? k('table.startsToday') : k('table.inDays', { count: when.days, value: formatNumber(when.days) })}
            </span>
          )}
        </TableCell>
        <TableCell className={TD}>
          <ExamStatusChip status={e.status} />
        </TableCell>
      </TableRow>
    )
  }

  if (total === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={p.onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  const allOn = shown.length > 0 && shown.every((r) => p.selected.has(r.examId))
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <Table className="w-full">
          <TableHeader className="bg-[rgb(var(--background-primary))]">
            <TableRow>
              {p.selectable && (
                <TableHead scope="col" className={cn(TH, 'w-10 pr-0')}>
                  <Checkbox size="sm" checked={allOn} indeterminate={!allOn && shown.some((r) => p.selected.has(r.examId))} onChange={() => p.onToggleAll(shown.map((r) => r.examId), !allOn)} aria-label={k('selection.selectAll')} />
                </TableHead>
              )}
              <TableHead scope="col" className={TH}>{k('table.exam')}</TableHead>
              <TableHead scope="col" className={TH}>{k('table.grades')}</TableHead>
              <TableHead scope="col" className={TH}>{k('table.dates')}</TableHead>
              <TableHead scope="col" className={TH}>{k('table.status')}</TableHead>
            </TableRow>
          </TableHeader>
          {p.grouped ? (
            groupByGrade(shown, p.ctx.gradeOrder).map((g) => (
              <TableBody key={g.grade ?? 'none'}>
                <TableRow className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.6)]">
                  <TableHead scope="rowgroup" colSpan={cols} className="px-3 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {g.grade ? p.ctx.gradeLabel(g.grade) : k('table.allGradesOld')}
                    <span className="ml-2 text-xs font-normal text-[rgb(var(--text-tertiary))]">{k('table.groupCount', { count: g.rows.length })}</span>
                  </TableHead>
                </TableRow>
                {g.rows.map((r) => row(r, `${g.grade}-${r.examId}`))}
              </TableBody>
            ))
          ) : (
            <TableBody>
              <Fragment>{shown.map((r) => row(r, r.examId))}</Fragment>
            </TableBody>
          )}
        </Table>
      </div>
      <Pager
        className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
        page={page}
        pages={pages}
        from={(page - 1) * p.size + 1}
        to={Math.min(total, page * p.size)}
        total={total}
        size={p.size}
        sizes={[25, 50]}
        onPage={p.onPage}
        onSize={p.onSize}
        labels={{
          range: (from, to, all) => k('footer.range', { from, to, total: all }),
          rowsPerPage: k('footer.rowsPerPage'),
          previous: k('footer.previous'),
          next: k('footer.next'),
          page: (n) => k('footer.page', { page: n }),
          nav: k('footer.nav'),
        }}
      />
    </div>
  )
}
