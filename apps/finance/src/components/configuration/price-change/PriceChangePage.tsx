/**
 * Change price (Wave 3, H7): a new price as version 2 from the first day of a
 * month not billed yet, with what it does before it is saved: invoices
 * already issued keep their price, drafts still at the old price, children
 * on agreements, and what this year brings in more. Until a later start
 * works (edforge#1512) only "from the next bill" is sent.
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { bsToGregorian } from '@aibrains/shared-types'
import type { FeeStructure } from '@edforge/types'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Textarea, cn } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useFeeStructureVersions, useFeeStructures, useSchoolAgreements, useUpdateFeeStructure, useYearInvoices } from '@edforge/finance-services'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, dayLabel, monthName, monthShort, yearMonths } from '../../../lib/finance'
import { backendPending } from '../../../lib/backend-pending'
import { sanitizeAmountInput } from '../../../utils/amount'
import { monthStarts, priceBlock, priceEffect, startOptions } from './price-change-model'

const SEG = 'inline-flex h-9 items-center rounded-lg border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const SEG_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.8)]'
const SEG_ON = 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'

export function PriceChangePage({ fee }: { fee: FeeStructure }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`priceChange.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const versionCount = useFeeStructureVersions(schoolId, fee.id).data?.length || 1
  const settings = useFinanceSettings()
  const kind = calendarKind(settings.calendarSystem)
  const today = useSchoolToday()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 })

  const year = (useAcademicYears(schoolId).data ?? []).find((y) => y.yearId === fee.academicYearId)
  const fees = useFeeStructures(schoolId).data ?? []
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const invoices = invoicesQuery.data ?? []
  // Until this year's bills are in, nothing is known to be billed ahead: show that and keep the change off.
  const counting = !year || !invoicesQuery.isSuccess
  const agreements = useSchoolAgreements(schoolId).data?.items ?? []
  const update = useUpdateFeeStructure(schoolId)

  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, kind) : []), [year?.startDate, kind])
  const starts = useMemo(() => monthStarts(months, kind, bsToGregorian), [months, kind])
  const options = startOptions(starts, today)
  const [amountText, setAmountText] = useState('')
  const [startIndex, setStartIndex] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const start = options.find((o) => o.index === startIndex) ?? options[0]
  const newAmount = Number(amountText.replace(/,/g, ''))
  const effect = priceEffect({ fee, fees, invoices, agreements, newAmount: newAmount > 0 ? newAmount : fee.amount, start, today })
  const block = priceBlock({ fee, newAmount, reason, start, effect })
  const monthLabel = (i: number) => (months[i] ? monthName(months[i], kind, lang) : '')

  const submit = async () => {
    setTried(true)
    setRefused(null)
    if (block === 'later') {
      backendPending(k('laterFeature'), ['PATCH /finance/schools/:s/fee-structures/:id · a new price from a later month (edforge#1512)'], { everyClick: true })
      return
    }
    if (counting || block || !start) return
    try {
      const saved = await update.mutateAsync({ id: fee.id, data: { amount: newAmount, effectiveFrom: start.day, reason: reason.trim() } })
      toast.success(k('done', { name: fee.name, amount: money(effect.after), month: monthLabel(start.index) }))
      void navigate({ to: '/configuration/fee-structures', search: { sel: saved?.id ?? fee.id } })
    } catch (err) {
      const code = (err as { response?: { data?: { code?: string } } } | null)?.response?.data?.code
      setRefused(code === 'FEE_STRUCTURE_NOT_CURRENT' ? k('notCurrent') : k('failed'))
    }
  }

  const ups = [5, 10].map((p) => ({ label: `+${p}%`, value: Math.round(fee.amount * (1 + p / 100)) }))
  const showBlock = !counting && block && (tried || block === 'billedAhead' || block === 'later' || block === 'inactive') && block !== 'same'
  return (
    <div className="flex flex-col gap-5 p-6">
      <header>
        <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{k('title', { name: fee.name })}</h1>
        <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{k(counting ? 'metaCounting' : 'meta', { version: versionCount, date: dayLabel(fee.effectiveFrom, kind, lang), count: effect.children })}</p>
      </header>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
            <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{k('newPrice')}</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <Field controlId="price-now" label={k('now')} optionalText={null} readOnly helperText={k(`per.${fee.frequency}`)}>
                <Input value={money(fee.amount)} readOnly />
              </Field>
              <Field controlId="price-new" label={k('new')} required error={tried && block === 'amount' ? k('errors.amount') : undefined} helperText={newAmount > 0 && newAmount !== fee.amount ? k('diff', { amount: money(Math.abs(newAmount - fee.amount)), sign: newAmount > fee.amount ? '+' : '−', pct: Math.abs(effect.percent) }) : undefined}>
                <Input inputMode="decimal" value={amountText} placeholder={String(fee.amount)} onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value, amountText))} />
              </Field>
              <Field label={k('quick')} optionalText={null}>
                <span className="flex gap-2">
                  {ups.map((u) => <button key={u.label} type="button" className={cn(SEG, newAmount === u.value ? SEG_ON : SEG_OFF)} onClick={() => setAmountText(String(u.value))}>{u.label}</button>)}
                </span>
              </Field>
            </div>
            <Field label={k('from')} optionalText={null} helperText={k('fromHelp')}>
              <span role="radiogroup" aria-label={k('from')} className="flex flex-wrap gap-2">
                {options.map((o) => (
                  <button key={o.index} type="button" role="radio" aria-checked={start?.index === o.index} className={cn(SEG, start?.index === o.index ? SEG_ON : SEG_OFF)} onClick={() => setStartIndex(o.index)}>
                    {k('fromMonth', { month: monthLabel(o.index) })}{o.next ? ` · ${k('nextBills')}` : ''}
                  </button>
                ))}
              </span>
            </Field>
            <Field controlId="price-reason" label={k('why')} required error={tried && block === 'reason' ? k('errors.reason') : undefined} helperText={k('whyHelp')}>
              <Textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </section>
          {months.length === 12 && start && (
            <section className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
              <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{k('yearTitle')}</h2>
              <span role="img" aria-label={k('yearAria', { before: money(effect.before), after: money(effect.after), month: monthLabel(start.index) })} className="grid grid-cols-12 gap-0.5">
                {months.map((m, i) => (
                  <span key={`${m.year}-${m.month}`} className="flex flex-col items-center gap-0.5 text-xs text-[rgb(var(--text-tertiary))]">
                    <i className={cn('block h-5 w-full rounded-sm', i < start.index ? 'bg-[rgb(var(--state-warning-mark))]' : 'bg-[rgb(var(--area-academics-mark))]', starts[i] <= today && 'opacity-45')} />
                    {lang === 'en' ? monthShort(m, kind, 'en') : monthName(m, kind, lang).slice(0, 3)}
                  </span>
                ))}
              </span>
              <span className="flex flex-wrap gap-x-4 text-xs text-[rgb(var(--text-secondary))]">
                <span><i className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-[rgb(var(--state-warning-mark))]" aria-hidden="true" />{money(effect.before)}</span>
                <span><i className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-[rgb(var(--area-academics-mark))]" aria-hidden="true" />{money(effect.after)}</span>
                <span>{k('faded')}</span>
              </span>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={k('changes')}>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
            <div className="flex items-center justify-between border-b border-[rgb(var(--border-secondary))] px-4 py-3">
              <h2 className="text-sm font-bold text-[rgb(var(--text-primary))]">{k('changes')}</h2>
              <span className="rounded-full bg-[rgb(var(--area-academics-soft))] px-2 text-xs font-bold text-[rgb(var(--area-academics-ink))]">v{versionCount} → v{versionCount + 1}</span>
            </div>
            {counting ? <p role="status" className="px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">{k('counting')}</p> : (
            <ul className="flex flex-col gap-3 px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">
              <li><b className="text-[rgb(var(--text-primary))]">{k('keepIssued', { count: effect.issued, amount: money(effect.before) })}</b> {k('keepIssuedSub')}</li>
              {start && <li><b className="text-[rgb(var(--text-primary))]">{k('nextBills2', { month: monthLabel(start.index), amount: money(effect.after) })}</b> {effect.billsLeft > 0 && effect.extra !== 0 ? k('extra', { count: effect.children - effect.onAgreement, bills: effect.billsLeft, amount: money(Math.abs(effect.extra)), dir: effect.extra > 0 ? k('more') : k('less') }) : ''}</li>}
              {effect.drafts > 0 && <li className="text-[rgb(var(--state-warning-fg))]"><b>{k('drafts', { count: effect.drafts, amount: money(effect.before) })}</b> {k('draftsSub')}</li>}
              <li>{effect.onAgreement > 0 ? k('agreements', { count: effect.onAgreement }) : k('noAgreements')}</li>
            </ul>
            )}
          </div>
          {showBlock && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{k(`blocks.${block}`, { count: effect.billedAhead, month: start ? monthLabel(start.index) : '' })}</p>}
          {refused && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{refused}</p>}
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={counting || update.isPending || block === 'billedAhead' || block === 'inactive'} onClick={() => void submit()}>
              {update.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              {start ? k('submit', { month: monthLabel(start.index) }) : k('submitNoMonth')}
            </Button>
            <Link to="/configuration/fee-structures" search={{ sel: fee.id }} className="inline-flex h-10 items-center rounded-lg border border-[rgb(var(--border-primary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{k('cancel')}</Link>
          </div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('footnote')}</p>
        </aside>
      </div>
    </div>
  )
}
