/**
 * Leave rows on the list board (desktop and tablet, #790 S8-08): the columns
 * come from the Leave ListSpec (`leaveListSpec`): who, when, type,
 * classrooms and the answer, with an inline Approve (or Review) and Turn down
 * for a waiting request. Waiting comes first. Each row is a link to this
 * page with `?sel=` (RowLink): a click or Enter opens the request in the
 * quick look, and a new tab lands on the same request. 25 rows a page
 * (25 / 50 / 100), the page in the URL. Phones use PhoneLeave.
 */
import { useTranslation } from '@edforge/i18n'
import { Pager, RowLink, ROW_LINK_CONTROL, ROW_LINK_ROW, TABLET_HIDDEN, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn, devicePage, searchHref, visibleFields, type ListSpec } from '@edforge/ui'
import type { LeaveRow } from '../../lib/people'

const TH = 'h-auto px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function LeaveList({ spec, rows, selectedId, onOpen, emptyText, onClear, page, size, onPage, onSize, compact }: {
  spec: ListSpec<LeaveRow>
  rows: readonly LeaveRow[]
  selectedId?: string
  onOpen: (row: LeaveRow) => void
  emptyText: string
  onClear?: () => void
  page: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  /** The quick look (or Record leave) is open beside the list: priority-2 columns give way. */
  compact?: boolean
}) {
  const { t } = useTranslation('people')
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p className="font-semibold text-[rgb(var(--text-primary))]">{emptyText}</p>
        {onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={onClear}>{t('staffList.empty.clear')}</button>}
      </div>
    )
  }
  const slice = devicePage(rows, { page, size })
  const fields = visibleFields(spec.fields, { layout: 'desktop', quickLook: compact })
  const cellClass = (f: (typeof fields)[number]) => cn(f.priority === 3 && TABLET_HIDDEN, f.column?.align === 'end' && 'text-right', f.column?.className)
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]" data-list={spec.id}>
      <Table className="min-w-max xl:min-w-0">
        <caption className="sr-only">{t('leaveBoard.table.caption')}</caption>
        <TableHeader className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
          <tr>
            {fields.map((f) => (
              <TableHead key={f.id} scope="col" className={cn(TH, cellClass(f))}>{f.label}</TableHead>
            ))}
          </tr>
        </TableHeader>
        <TableBody className="divide-y divide-[rgb(var(--border-secondary))]">
          {slice.rows.map((r) => {
            const id = spec.rowId(r)
            const on = selectedId === id
            return (
              <TableRow
                key={id}
                aria-selected={on}
                className={cn(
                  ROW_LINK_ROW,
                  'cursor-pointer border-0 hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                  on && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
                )}
              >
                {fields.map((f, i) => (
                  <TableCell key={f.id} className={cn(TD, cellClass(f), f.id === 'answer' && ROW_LINK_CONTROL)}>
                    {i === 0 ? (
                      <RowLink href={searchHref({ sel: on ? undefined : id, rec: undefined })} onOpen={() => onOpen(r)} data-row-id={id} aria-label={r.leave.staffName} className="block">
                        {f.value(r)}
                      </RowLink>
                    ) : (
                      f.value(r)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <Pager
        className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
        page={slice.page}
        pages={slice.pages}
        from={slice.from}
        to={slice.to}
        total={slice.total}
        size={size}
        sizes={spec.sizes}
        onPage={onPage}
        onSize={onSize}
      />
    </div>
  )
}
