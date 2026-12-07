/**
 * The staff rows on the list board (P-2 Staff, #790 S8-03): the columns come
 * from the Staff ListSpec (`staffListSpec`): Person, Today, Classrooms, Set
 * up, Login; a tablet drops Classrooms and Set up, Quick look drops Login.
 * Each row is a link to this page with `?sel=` (RowLink): a click or Enter
 * opens the quick look, clicking the open row closes it, and a new tab lands
 * on the same quick look. 25 rows a page (25 / 50 / 100), the page in the
 * URL. Cards show the same page as cards; phones use PhoneStaff.
 */
import { useTranslation } from '@edforge/i18n'
import { Pager, RowLink, ROW_LINK_CONTROL, ROW_LINK_ROW, TABLET_HIDDEN, cn, devicePage, searchHref, visibleFields, type ListSpec } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { PersonRow } from '../../lib/people'
import { LoginChip, TodayChip } from '../people-ui/parts'
import { StaffClassrooms, StaffPerson, StaffSetUp } from './staff-cells'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function StaffList(p: {
  spec: ListSpec<PersonRow>
  rows: readonly PersonRow[]
  selectedId?: string
  onOpen: (row: PersonRow) => void
  /** Ticked rows; absent hides the boxes. */
  checked?: ReadonlySet<string>
  onCheck?: (id: string, on: boolean) => void
  onCheckAll?: (ids: string[], on: boolean) => void
  page: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: priority-2 columns give way. */
  compact?: boolean
  /** Readiness and login are not the caller's to see (directory view). */
  directory?: boolean
  cards?: boolean
}) {
  const { t } = useTranslation('people')
  const slice = devicePage(p.rows, { page: p.page, size: p.size })
  const visible = slice.rows
  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p className="text-base font-semibold text-[rgb(var(--text-primary))]">{p.emptyText}</p>
        {p.onClear && (
          <p className="mt-1">
            {t('staffList.empty.tryAnother')}{' '}
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onClear}>{t('staffList.empty.clear').toLowerCase()}</button>
          </p>
        )}
      </div>
    )
  }
  const pager = (
    <Pager
      className="border-t border-[rgb(var(--border-secondary))] px-4 py-3 first:border-t-0"
      page={slice.page}
      pages={slice.pages}
      from={slice.from}
      to={slice.to}
      total={slice.total}
      size={p.size}
      sizes={p.spec.sizes}
      onPage={p.onPage}
      onSize={p.onSize}
    />
  )
  const href = (r: PersonRow) => searchHref({ sel: p.selectedId === r.id ? undefined : r.id })
  if (p.cards) {
    return (
      <div className="flex flex-col gap-3">
        <ul className={'grid grid-cols-1 gap-3 text-sm md:grid-cols-2 2xl:grid-cols-3'} aria-label={t('staffList.table.caption')}>
          {visible.map((r) => (
            <li
              key={r.id}
              className={cn(
                ROW_LINK_ROW,
                'flex h-full min-h-11 w-full flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left hover:border-[rgb(var(--border-primary)/0.6)]',
                p.selectedId === r.id && 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft)/0.45)]',
              )}
            >
              <RowLink href={href(r)} onOpen={() => p.onOpen(r)} data-row-id={r.id} aria-current={p.selectedId === r.id || undefined} className="flex flex-col rounded-2xl">
                <StaffPerson row={r} />
              </RowLink>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <TodayChip today={r.today} compact />
                {!p.directory && <StaffSetUp row={r} />}
              </span>
              {!p.directory && (
                <span className="flex items-center justify-between gap-2 border-t border-[rgb(var(--border-secondary))] pt-2.5">
                  <StaffClassrooms row={r} />
                  <LoginChip login={r.login} />
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">{pager}</div>
      </div>
    )
  }
  const fields = visibleFields(p.spec.fields, { layout: 'desktop', quickLook: p.compact })
  const ids = visible.map((r) => r.id)
  const all = !!p.checked && ids.length > 0 && ids.every((id) => p.checked!.has(id))
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]" data-list={p.spec.id}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm xl:min-w-0">
          <caption className="sr-only">{t('staffList.table.caption')}</caption>
          <thead className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              {p.checked && (
                <th className="w-10 pl-4">
                  <Checkbox size="sm" aria-label={t('staffList.table.selectPage')} checked={all} onChange={(e) => p.onCheckAll?.(ids, e.target.checked)} />
                </th>
              )}
              {fields.map((f) => (
                <th key={f.id} scope="col" className={cn(TH, f.priority === 3 && TABLET_HIDDEN)}>{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {visible.map((r) => {
              const on = p.selectedId === r.id
              return (
                <tr
                  key={r.id}
                  aria-selected={on}
                  className={cn(
                    ROW_LINK_ROW,
                    'cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                    on && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))] hover:bg-[rgb(var(--tint-soft)/0.55)]',
                  )}
                >
                  {p.checked && (
                    <td className={cn('w-10 pl-4', ROW_LINK_CONTROL)}>
                      <Checkbox size="sm" aria-label={t('staffList.table.select', { name: r.name })} checked={p.checked.has(r.id)} onChange={(e) => p.onCheck?.(r.id, e.target.checked)} />
                    </td>
                  )}
                  {fields.map((f, i) => (
                    <td key={f.id} className={cn(TD, f.priority === 3 && TABLET_HIDDEN)}>
                      {i === 0 ? (
                        <RowLink href={href(r)} onOpen={() => p.onOpen(r)} data-row-id={r.id} aria-label={r.name} className="block">
                          {f.value(r)}
                        </RowLink>
                      ) : (
                        f.value(r)
                      )}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pager}
    </div>
  )
}
