/**
 * Many waiting cheques: each shrinks to its edge in a row, grouped by how long
 * it has been at the bank, with a search over name, cheque number and receipt.
 * Each group shows its first few and "and N more".
 */
import { useMemo, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, SearchBar } from '@edforge/ui'
import { ChevronDown } from 'lucide-react'
import { chequeReference, matchesCheque, waitGroupOf, type WaitGroup, type WaitingCheque } from './cheque-view'
import { ChequeButtons, ChequeDays, type ChequeActions } from './ChequeRow'
import type { ChequeFormat } from './cheque-format'

const GROUPS: readonly WaitGroup[] = ['late', 'usual', 'recent']
const FIRST = 5

export function BigChequeList({ cheques, fmt, actions }: { cheques: readonly WaitingCheque[]; fmt: ChequeFormat; actions: ChequeActions }) {
  const { t } = useTranslation('payments')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<ReadonlySet<WaitGroup>>(new Set())
  const shown = useMemo(() => cheques.filter((c) => matchesCheque(c.payment, query)), [cheques, query])
  const oldestId = cheques[0]?.payment.id

  return (
    <div>
      <div className="mb-4 flex">
        <SearchBar value={query} onChange={setQuery} placeholder={t('chequesPage.search')} aria-label={t('chequesPage.searchLabel')} shape="pill" className="w-80 phone:w-auto phone:flex-1" />
      </div>
      {shown.length === 0 && <p className="py-6 text-sm text-secondary">{t('chequesPage.noMatch', { q: query.trim() })}</p>}
      {GROUPS.map((group) => {
        const rows = shown.filter((c) => waitGroupOf(c) === group)
        if (rows.length === 0) return null
        const all = open.has(group) || query.trim() !== ''
        const visible = all ? rows : rows.slice(0, FIRST)
        const id = `chq-g-${group}`
        return (
          <section key={group} aria-labelledby={id} className="mb-5">
            <h2 id={id} className="mb-2 text-sm font-semibold text-secondary">
              {t(`chequesPage.group.${group}`, { count: rows.length, num: fmt.num(rows.length) })}
            </h2>
            <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
              {visible.map((c) => {
                const p = c.payment
                return (
                  <li key={p.id} className="flex items-center gap-3.5 border-t-[0.5px] border-separator px-4 py-3 first:border-t-0 phone:flex-wrap">
                    <span className="flex w-40 flex-none flex-col rounded-lg border-[0.5px] border-primary bg-background-primary px-2.5 py-1.5 phone:order-3 phone:ml-[52px] phone:w-auto phone:flex-[1_1_100%] phone:flex-row phone:items-baseline phone:justify-between phone:gap-2" data-clarity-mask="true">
                      <b className="whitespace-nowrap text-base font-bold leading-5 tabular-nums">{fmt.money(p.amount)}</b>
                      <small className="min-w-0 truncate text-xs leading-4 text-secondary phone:flex-1 phone:text-right">{chequeReference(p) ?? t('chequesPage.slip.noRef')}</small>
                    </span>
                    <Avatar size="sm" name={p.studentName} personId={p.studentId ?? undefined} personKind="student" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-primary" data-clarity-mask="true">{p.studentName ?? '—'}</span>
                      <span className="block truncate text-xs leading-4 text-secondary">
                        {[fmt.grade(p.gradeLevel), p.receiptNumber].filter(Boolean).join(' · ')} · <ChequeDays cheque={c} fmt={fmt} />
                      </span>
                    </span>
                    {actions.canAct && (
                      <span className="flex-none phone:order-4 phone:ml-[52px] phone:flex-[1_1_100%]">
                        <ChequeButtons cheque={c} primary={p.id === oldestId} actions={actions} compact />
                      </span>
                    )}
                  </li>
                )
              })}
              {!all && rows.length > FIRST && (
                <li className="border-t-[0.5px] border-separator">
                  <Button variant="ghost" className="min-h-11 w-full justify-start rounded-none px-4 text-tint-ink" onClick={() => setOpen((prev) => new Set([...prev, group]))}>
                    {t('chequesPage.group.more', { count: rows.length - FIRST, num: fmt.num(rows.length - FIRST) })}
                    <ChevronDown aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </li>
              )}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
