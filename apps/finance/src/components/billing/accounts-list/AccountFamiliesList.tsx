/**
 * Student accounts by family (edforge#1768, `view=families`): one row per family that has a
 * child with an account, what the family owes, and each child with a link to their account.
 */
import { Link } from '@tanstack/react-router'
import { carryName } from '@edforge/config/carried-name'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import type { AccountFamily } from '@edforge/finance-services'

export interface AccountFamiliesListProps {
  families: readonly AccountFamily[]
  loading: boolean
  hasMore: boolean
  loadingMore: boolean
  partial: boolean
  money: (n: number) => string
  gradeLabel: (g: string) => string
  onLoadMore: () => void
}

const TH = 'px-4 py-2.5 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]'

export function AccountFamiliesList(p: AccountFamiliesListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.families.${key}`, o)
  if (p.loading) return <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
  if (p.families.length === 0) {
    // While pages are left, nothing here means none found yet.
    return (
      <div className="flex flex-wrap items-center gap-3 px-1 text-sm text-[rgb(var(--text-secondary))]">
        <p>{k(p.hasMore ? 'soFar' : 'empty')}</p>
        {p.hasMore && (
          <Button variant="secondary" size="sm" disabled={p.loadingMore} onClick={p.onLoadMore}>{k('loadMore')}</Button>
        )}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {p.partial && <p role="status" className="text-sm text-[rgb(var(--state-warning-fg))]">{k('partial')}</p>}
      <div className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <table className="w-full text-sm">
          <thead className="border-b border-[rgb(var(--border-primary))]">
            <tr>
              <th scope="col" className={TH}>{k('family')}</th>
              <th scope="col" className={TH}>{k('children')}</th>
              <th scope="col" className={`${TH} text-right`}>{k('owed')}</th>
            </tr>
          </thead>
          <tbody>
            {p.families.map((f) => (
              <tr key={f.familyId} className="border-b border-[rgb(var(--border-primary))] align-top last:border-b-0">
                <td className="px-4 py-3 font-semibold text-[rgb(var(--text-primary))]">{f.name}</td>
                <td className="px-4 py-3">
                  <ul className="space-y-1">
                    {f.members.map((m) => (
                      <li key={m.studentId} className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <Link to="/accounts/$studentId" params={{ studentId: m.studentId }} state={carryName(m.name)} className="text-[rgb(var(--text-primary))] hover:underline">
                          {m.name}
                          {m.gradeLevel && <span className="ml-1.5 text-xs text-[rgb(var(--text-tertiary))]">{p.gradeLabel(m.gradeLevel)}</span>}
                        </Link>
                        <span className="tabular-nums text-[rgb(var(--text-secondary))]">{p.money(m.owed)}</span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums text-[rgb(var(--text-primary))]">{p.money(f.owed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {p.hasMore && (
        <Button variant="secondary" size="sm" disabled={p.loadingMore} onClick={p.onLoadMore}>{k('loadMore')}</Button>
      )}
    </div>
  )
}
