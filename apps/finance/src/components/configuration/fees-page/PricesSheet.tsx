/** Print prices: the page families get, shown before it prints. */
import { useEffect } from 'react'
import { toast } from 'sonner'
import { Button, Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSchoolBranding } from '@edforge/identity-services'
import { oneForAll, pricePage, printPricePage } from './price-page'
import type { CatalogEntry } from '../../../lib/finance'

export function PricesSheet({ entries, grades, gradeLabel, money, schoolId, schoolName, yearLabel, onClose }: {
  entries: readonly CatalogEntry[]
  grades: readonly string[]
  gradeLabel: (g: string) => string
  money: (n: number) => string
  schoolId: string
  schoolName?: string
  yearLabel: string
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.prices.${key}`, o)
  const page = pricePage(entries, grades, (kind, e) =>
    kind === 'tuition' ? k('tuition') : k(kind, { name: e!.fee.name, how: k(`how.${e!.fee.frequency}`) }),
  )
  const columns = page.columns.map((c) => (c.length === 1 ? gradeLabel(c[0]!) : k('span', { from: gradeLabel(c[0]!), to: gradeLabel(c[c.length - 1]!) })))
  const title = k('subtitle', { year: yearLabel })
  // A fee with no set price has no figure to put in the table; it is named under it.
  const asCome = entries.filter((e) => e.fee.isActive && e.standing !== 'test' && e.fee.amountVaries).map((e) => e.fee.name)
  const note = asCome.length ? k('varies', { names: asCome.join(', ') }) : undefined
  const cell = (n: number | null) => (n === null ? '—' : money(n))
  const { data, isError, isLoading } = useSchoolBranding(schoolId)
  const failed = k('letterheadFailed')
  useEffect(() => {
    if (isError) toast.warning(failed, { id: 'price-page-letterhead' })
  }, [isError, failed])
  const branding = data?.branding
  const contact = [branding?.phone, branding?.email].filter(Boolean).join(' · ')
  const letterhead = {
    name: branding?.formalName || schoolName,
    lines: [...(branding?.addressLines ?? []), ...(contact ? [contact] : [])],
    logoUrl: data?.urls?.logo,
  }
  const print = () => {
    if (!printPricePage({ title, letterhead, head: k('grades'), columns, rows: page.rows, money, note })) toast.error(k('popup'))
  }
  return (
    <Sheet
      open
      onClose={onClose}
      className="ef-sheet--card"
      title={k('title')}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>{k('close')}</Button>
          <Button className="flex-1" isLoading={isLoading} onClick={print}>{k('print')}</Button>
        </div>
      }
    >
      <div className="overflow-x-auto rounded-lg border border-[rgb(var(--separator))] p-5">
        {letterhead.logoUrl && <img src={letterhead.logoUrl} alt="" className="mb-1.5 h-14 max-w-40 object-contain" />}
        {letterhead.name && <p className="m-0 text-lg font-semibold text-[rgb(var(--text-primary))]">{letterhead.name}</p>}
        {letterhead.lines.map((line) => <p key={line} className="m-0 text-xs text-[rgb(var(--text-secondary))]">{line}</p>)}
        <p className="mt-2 mb-3 text-sm text-[rgb(var(--text-secondary))]">{title}</p>
        <table className="w-full text-sm tabular-nums text-[rgb(var(--text-primary))]">
          <thead>
            <tr className="text-[rgb(var(--text-secondary))]">
              <th scope="col" className="text-left font-normal">{k('grades')}</th>
              {columns.map((c) => <th key={c} scope="col" className="pl-3 text-right font-normal whitespace-nowrap">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.label} className="border-t border-[rgb(var(--separator))]">
                <th scope="row" className="py-2 text-left font-normal">{r.label}</th>
                {oneForAll(r) ? (
                  <td colSpan={r.cells.length} className="pl-3 text-right">{cell(r.cells[0]!)}</td>
                ) : (
                  r.cells.map((n, i) => <td key={columns[i]} className="pl-3 text-right whitespace-nowrap">{cell(n)}</td>)
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {note && <p className="mt-3 mb-0 text-xs text-[rgb(var(--text-secondary))]">{note}</p>}
      </div>
    </Sheet>
  )
}
