/**
 * The exams table (S8-07): the columns come from `examsListSpec` (Exam with
 * its type, term and flag on a second line · Grades · Dates · Status), the
 * rows in their stage — Ready to publish, Entering marks, Coming up,
 * Published — or by grade. Stage group rows show from a full page up (the
 * list board drops them under 25 rows); By grade always shows its groups.
 *
 * Each row is a link to this page with `?sel=` (S6-05, L-5): a click or Enter
 * opens the quick look, clicking the open row closes it, and a new tab or a
 * copied link lands on the same quick look. The checkbox selects without
 * opening it. 25 rows a page (25 / 50 / 100).
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import {
  Pager,
  RowLink,
  ROW_LINK_CONTROL,
  ROW_LINK_ROW,
  TABLET_HIDDEN,
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type FieldSpec,
  type ListSelection,
} from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import { groupByGrade } from '../../../lib/exams/list-view'
import { groupByStage, STAGE_ROWS_FROM } from '../../../lib/exams/stages'
import { useAcademicsI18n } from '../../../lib/i18n'

export const EXAM_PAGE_SIZES = [25, 50, 100] as const

export interface ExamsListProps {
  /** The visible columns (`visibleFields` of the spec's table fields). */
  columns: readonly FieldSpec<ExamResponseDto>[]
  /** The exam cell's second line. */
  sub: FieldSpec<ExamResponseDto>
  /** In the order the table shows them: `examsInOrder`. */
  rows: readonly ExamResponseDto[]
  grouped: 'stage' | 'grade'
  gradeOrder: readonly string[]
  gradeLabel: (code: string) => string
  openId?: string
  href: (id: string) => string
  onOpen: (id: string) => void
  /** null when the person may not act on exams in bulk. */
  selection: ListSelection | null
  page: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

/** The page of rows, after the stage or grade order the table shows them in. */
export function examsInOrder(rows: readonly ExamResponseDto[], grouped: 'stage' | 'grade', gradeOrder: readonly string[]): ExamResponseDto[] {
  return grouped === 'grade' ? groupByGrade(rows, gradeOrder).flatMap((g) => g.rows) : groupByStage(rows).flatMap((g) => g.rows)
}

export function ExamsList(p: ExamsListProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const total = p.rows.length
  const pages = Math.max(1, Math.ceil(total / p.size))
  const page = Math.min(p.page, pages)
  const shown = p.rows.slice((page - 1) * p.size, page * p.size)
  const cols = p.columns.length + (p.selection ? 1 : 0)
  const sel = p.selection

  const row = (e: ExamResponseDto, key: string) => {
    const isOpen = p.openId === e.examId
    const selected = !!sel?.isSelected(e.examId)
    return (
      <TableRow
        key={key}
        data-exam-row={e.examId}
        aria-selected={isOpen || undefined}
        className={cn(
          ROW_LINK_ROW,
          'cursor-pointer border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] text-sm hover:bg-[rgb(var(--background-primary)/0.6)]',
          selected && 'bg-[rgb(var(--tint-soft)/0.3)]',
          isOpen && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
        )}
      >
        {sel && (
          <TableCell className={cn(TD, ROW_LINK_CONTROL, 'w-10 pr-0')}>
            <Checkbox size="sm" checked={selected} onChange={() => sel.toggle(e.examId)} aria-label={k('selection.selectRow', { name: e.examName })} />
          </TableCell>
        )}
        {p.columns.map((f) =>
          f.id === 'exam' ? (
            <TableCell key={f.id} className={TD}>
              <RowLink
                href={p.href(e.examId)}
                onOpen={() => p.onOpen(e.examId)}
                data-row-id={e.examId}
                aria-label={k('table.rowAria', { name: e.examName, status: t(`examModule.status.${e.status}`) })}
                aria-expanded={isOpen}
                className="block font-semibold text-[rgb(var(--text-primary))]"
              >
                {e.examName}
              </RowLink>
              {p.sub.value(e)}
            </TableCell>
          ) : (
            <TableCell key={f.id} className={cn(TD, f.priority === 3 && TABLET_HIDDEN)}>
              {f.value(e)}
            </TableCell>
          ),
        )}
      </TableRow>
    )
  }

  const groupHead = (key: string, label: string, count: number) => (
    <TableRow key={`h-${key}`} className="border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-primary)/0.6)]">
      <TableHead scope="rowgroup" colSpan={cols} className="px-3 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
        {label}
        <span className="ml-2 text-xs font-normal text-[rgb(var(--text-tertiary))]">{k('table.groupCount', { count })}</span>
      </TableHead>
    </TableRow>
  )

  const allOn = sel?.page === 'all'
  return (
    <div className="overflow-x-auto rounded-2xl border-[0.5px] border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary))]">
      <Table className="w-full">
        <TableHeader className="bg-[rgb(var(--background-primary))]">
          <TableRow>
            {sel && (
              <TableHead scope="col" className={cn(TH, 'w-10 pr-0')}>
                <Checkbox size="sm" checked={allOn} indeterminate={sel.page === 'some'} onChange={() => sel.togglePage()} aria-label={k('selection.selectAll')} />
              </TableHead>
            )}
            {p.columns.map((f) => (
              <TableHead key={f.id} scope="col" className={cn(TH, f.priority === 3 && TABLET_HIDDEN)}>
                {f.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {p.grouped === 'grade' ? (
          groupByGrade(shown, p.gradeOrder).map((g) => (
            <TableBody key={g.grade ?? 'none'}>
              {groupHead(g.grade ?? 'none', g.grade ? p.gradeLabel(g.grade) : k('table.allGradesOld'), g.rows.length)}
              {g.rows.map((r) => row(r, `${g.grade}-${r.examId}`))}
            </TableBody>
          ))
        ) : total >= STAGE_ROWS_FROM ? (
          groupByStage(shown).map((g) => (
            <TableBody key={g.stage.key}>
              {groupHead(g.stage.key, t(g.stage.label), g.rows.length)}
              {g.rows.map((r) => row(r, r.examId))}
            </TableBody>
          ))
        ) : (
          <TableBody>{shown.map((r) => row(r, r.examId))}</TableBody>
        )}
      </Table>
      {total > EXAM_PAGE_SIZES[0] && (
        <Pager
          className="border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-4 py-3"
          page={page}
          pages={pages}
          from={(page - 1) * p.size + 1}
          to={Math.min(total, page * p.size)}
          total={total}
          size={p.size}
          sizes={EXAM_PAGE_SIZES}
          onPage={p.onPage}
          onSize={p.onSize}
          labels={{
            range: (from, to, all) => k('footer.range', { from: formatNumber(from), to: formatNumber(to), total: formatNumber(all) }),
            rowsPerPage: k('footer.rowsPerPage'),
            previous: k('footer.previous'),
            next: k('footer.next'),
            page: (n) => k('footer.page', { page: formatNumber(n) }),
            nav: k('footer.nav'),
          }}
        />
      )}
    </div>
  )
}
