/**
 * New fee and Edit fee, as a page (Wave 3, H6). What it is, its price, who
 * pays it and from when on the left; on the right what a family pays (per
 * bill, a year, the rest of this year, the months it bills) and, when the
 * same fee already exists, "Change its price instead" as the main action.
 * Editing never changes the price or tax: that is Change price (version 2).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import type { FeeStructure } from '@edforge/types'
import { useTranslation } from '@edforge/i18n'
import { Button, Checkbox, DateInput, Field, Input, Select, cn } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useCreateFeeStructure, useFeeAssignments, useFeeStructures, useGradeCounts, useUpdateFeeStructure } from '@edforge/finance-services'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { calendarKind, dayLabel, monthName, monthShort, monthOf, yearMonths } from '../../../lib/finance'
import { gradeLabelOf } from '../../billing/generate-invoice/labels'
import { sanitizeAmountInput } from '../../../utils/amount'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { FEE_TYPES, FREQUENCIES, billingMonths, draftOf, duplicateOf, emptyDraft, isChosen, previewOf, toCreate, toUpdate, validate, type FeeDraft, type FeeField } from './fee-form-model'

const SEG = 'inline-flex h-9 items-center rounded-lg border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:opacity-50'
const SEG_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.8)]'
const SEG_ON = 'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]'

function refusal(error: unknown): { code?: string; message?: string } {
  const data = (error as { response?: { data?: { code?: string; message?: string } } } | null)?.response?.data
  return { code: data?.code, message: data?.message }
}

export function FeeFormPage({ fee }: { fee?: FeeStructure }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeForm.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const calendar = calendarKind(settings.calendarSystem)
  const today = useSchoolToday()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const years = useAcademicYears(schoolId).data ?? []
  const { label: yearLabel } = useYearLabel()
  const current = years.find((y) => y.isCurrent) ?? years.find((y) => y.status === 'active') ?? years[0]
  const fees = useFeeStructures(schoolId).data ?? []
  const { gradeCodes } = useSchoolGradeOptions(schoolId)
  const counts = useGradeCounts(schoolId).data
  const create = useCreateFeeStructure(schoolId)
  const update = useUpdateFeeStructure(schoolId)
  const editing = !!fee

  const [draft, setDraft] = useState<FeeDraft | null>(() => (fee ? draftOf(fee) : null))
  const [touched, setTouched] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  // The current year arrives after the first render: start the draft on it.
  const d: FeeDraft = draft ?? emptyDraft({ academicYearId: current?.yearId ?? '', today, yearEnd: current?.endDate, kind: calendar })
  const put = (patch: Partial<FeeDraft>) => setDraft({ ...d, ...patch })

  const year = years.find((y) => y.yearId === d.academicYearId) ?? current
  const errors = validate(d)
  const shownError = (f: FeeField) => (touched && errors[f] ? k(`errors.${errors[f]}`) : undefined)
  const dup = duplicateOf(d, fees, fee?.id)
  const grades = fee?.gradeLevels?.length ? [...new Set([...gradeCodes, ...fee.gradeLevels])] : gradeCodes
  const picked = d.allGrades ? grades : d.grades
  const assigned = useFeeAssignments(schoolId, d.optIn && fee ? fee.id : null).data
  // An opt-in fee bills the students assigned to it, not whole grades.
  const children = d.optIn
    ? (assigned?.length ?? 0)
    : (counts ?? []).filter((c) => picked.includes(c.gradeLevel)).reduce((n, c) => n + c.count, 0)
  const childrenKnown = d.optIn ? !fee || !!assigned : !!counts

  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, calendar) : []), [year?.startDate, calendar])
  const startIndex = Math.max(0, months.findIndex((m) => { const s = monthOf(d.effectiveFrom, calendar); return m.year === s.year && m.month === s.month }))
  const preview = previewOf(d, startIndex)
  const bills = new Set(billingMonths(d.frequency))

  const done = (id: string) => void navigate({ to: '/configuration/fee-structures', search: { sel: id } })
  const save = async (force = false) => {
    setTouched(true)
    setRefused(null)
    if (Object.keys(errors).length > 0) return
    if (dup && !force) return
    try {
      if (fee) {
        const patch = toUpdate(d, fee)
        if (Object.keys(patch).length === 0) return done(fee.id)
        const saved = await update.mutateAsync({ id: fee.id, data: patch })
        toast.success(k('updated', { name: d.name.trim() }))
        done(saved?.id ?? fee.id)
      } else {
        const saved = await create.mutateAsync(toCreate(d, year?.name ?? '', currency))
        toast.success(k('created', { name: d.name.trim() }))
        done(saved.id)
      }
    } catch (err) {
      const { code, message } = refusal(err)
      if (code === 'FEE_STRUCTURE_DUPLICATE') return setRefused(k('duplicateServer'))
      if (code === 'FEE_STRUCTURE_NOT_CURRENT') return setRefused(k('notCurrent'))
      setRefused(financeErrorMessage(err, t) ?? (message || k('failed')))
    }
  }
  const pending = create.isPending || update.isPending

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{editing ? k('editTitle', { name: fee.name }) : k('newTitle', { year: yearLabel(year) })}</h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{editing ? k('editSub') : k('newSub')}</p>
        </div>
      </header>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          <Section title={k('what')}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field controlId="fee-name" label={k('name')} required error={shownError('name')} helperText={k('nameHelp')}>
                <Input value={d.name} maxLength={200} onChange={(e) => put({ name: e.target.value })} />
              </Field>
              <Field controlId="fee-description" label={k('description')} optionalText={k('optional')} error={shownError('description')}>
                <Input value={d.description} maxLength={1000} onChange={(e) => put({ description: e.target.value })} />
              </Field>
            </div>
            <Field label={k('type')} helperText={editing ? k('typeLocked') : undefined}>
              <span role="group" aria-label={k('type')} className="flex flex-wrap gap-2">
                {FEE_TYPES.map((ft) => (
                  <button key={ft} type="button" disabled={editing} aria-pressed={d.feeType === ft} className={cn(SEG, d.feeType === ft ? SEG_ON : SEG_OFF)} onClick={() => put({ feeType: ft })}>
                    {k(`types.${ft}`)}
                  </button>
                ))}
              </span>
            </Field>
          </Section>

          <Section title={k('price')}>
            <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
              <Field controlId="fee-amount" label={k('amount')} required error={shownError('amount')} readOnly={editing} helperText={editing ? k('amountLocked') : undefined}>
                <Input inputMode="decimal" value={d.amountText} readOnly={editing} onChange={(e) => put({ amountText: sanitizeAmountInput(e.target.value, d.amountText) })} />
              </Field>
              <Field label={k('often')}>
                <span role="group" aria-label={k('often')} className="flex flex-wrap gap-2">
                  {FREQUENCIES.map((f) => (
                    <button key={f} type="button" aria-pressed={d.frequency === f} className={cn(SEG, d.frequency === f ? SEG_ON : SEG_OFF)} onClick={() => put({ frequency: f })}>{k(`freq.${f}`)}</button>
                  ))}
                </span>
              </Field>
            </div>
            <Field label={k('tax')} helperText={k('taxHelp')}>
              <span role="group" aria-label={k('tax')} className="flex flex-wrap gap-2">
                {(['none', 'VAT', 'PAN'] as const).map((tx) => (
                  <button key={tx} type="button" disabled={editing} aria-pressed={d.taxType === tx} className={cn(SEG, d.taxType === tx ? SEG_ON : SEG_OFF)} onClick={() => put({ taxType: tx })}>{k(`taxTypes.${tx}`)}</button>
                ))}
              </span>
            </Field>
            {editing && <Link to="/configuration/fee-structures/$feeId/price" params={{ feeId: fee.id }} className="self-start text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('changePriceLink')}</Link>}
          </Section>

          <Section title={k('who')} sub={touched && errors.grades ? undefined : d.optIn ? k('whoSubOptIn', { count: children }) : k('whoSub', { count: children })}>
            <span role="group" aria-label={k('appliesTo')} className="flex flex-wrap gap-2">
              {([false, true] as const).map((optIn) => (
                <button key={String(optIn)} type="button" aria-pressed={d.optIn === optIn} className={cn(SEG, d.optIn === optIn ? SEG_ON : SEG_OFF)} onClick={() => put({ optIn })}>
                  {k(optIn ? 'appliesOptIn' : 'appliesGrade')}
                </button>
              ))}
            </span>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{k(d.optIn ? 'appliesOptInHelp' : 'appliesGradeHelp')}</p>
            <Checkbox label={k(d.optIn ? 'allGradesOptIn' : 'allGrades')} checked={d.allGrades} onChange={(e) => put({ allGrades: e.target.checked })} />
            {!d.allGrades && (
              <span role="group" aria-label={k('grades')} className="flex flex-wrap gap-1.5">
                {grades.map((g) => {
                  const on = d.grades.includes(g)
                  const n = (counts ?? []).find((c) => c.gradeLevel === g)?.count
                  return (
                    <button key={g} type="button" aria-pressed={on} aria-label={`${gradeLabel(g)}${n !== undefined ? `, ${k('children', { count: n })}` : ''}`} className={cn(SEG, 'h-8 px-2.5', on ? 'border-[rgb(var(--crayon-gold))] bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]' : SEG_OFF)} onClick={() => put({ grades: on ? d.grades.filter((x) => x !== g) : [...d.grades, g] })}>
                      {g}
                    </button>
                  )
                })}
              </span>
            )}
            {shownError('grades') && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{shownError('grades')}</p>}
            {isChosen(d.feeType) && !d.optIn && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('chosen')}</p>}
            <Checkbox label={k('newOnly')} description={k('newOnlyHelp')} checked={d.newOnly} onChange={(e) => put({ newOnly: e.target.checked })} />
          </Section>

          <Section title={k('when')}>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label={k('year')} readOnly={editing}>
                <Select options={years.map((y) => ({ value: y.yearId, label: yearLabel(y) }))} value={d.academicYearId} disabled={editing} onChange={(v) => put({ academicYearId: v ?? '', effectiveTo: years.find((y) => y.yearId === v)?.endDate?.slice(0, 10) ?? d.effectiveTo })} />
              </Field>
              <DateInput id="fee-from" label={k('from')} value={d.effectiveFrom} onChange={(v) => put({ effectiveFrom: v })} calendarSystem={settings.calendarSystem} today={today} error={shownError('effectiveFrom')} />
              <DateInput id="fee-to" label={k('to')} value={d.effectiveTo} onChange={(v) => put({ effectiveTo: v })} calendarSystem={settings.calendarSystem} today={today} error={shownError('effectiveTo')} />
            </div>
            <Checkbox label={k('autoApply')} description={k('autoApplyHelp')} checked={d.autoApply} onChange={(e) => put({ autoApply: e.target.checked })} />
            <Checkbox label={k('proRate')} description={k(`proRateHelp.${d.frequency}`)} checked={d.proRate} disabled={d.frequency === 'one_time'} onChange={(e) => put({ proRate: e.target.checked })} />
          </Section>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={k('preview')}>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-sm">
            <div className="flex justify-between bg-[rgb(var(--crayon-gold-soft))] px-4 py-3 text-sm font-bold text-[rgb(var(--crayon-gold-ink))]"><span>{k('preview')}</span><span>{yearLabel(year)}</span></div>
            <div className="flex flex-col gap-3 px-4 py-4">
              <span className="flex items-baseline gap-2">
                <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(d.frequency === 'one_time' ? preview.perBill : preview.perYear)}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))]">{d.frequency === 'one_time' ? k('once') : k('perYear')}</span>
              </span>
              {months.length === 12 && (
                <span role="img" aria-label={k('billsIn', { months: months.filter((_, i) => bills.has(i)).map((m) => monthName(m, calendar, lang)).join(', ') })} className="grid grid-cols-6 gap-0.5 sm:grid-cols-12">
                  {months.map((m, i) => (
                    <span key={`${m.year}-${m.month}`} className="flex flex-col items-center gap-0.5 text-xs text-[rgb(var(--text-tertiary))]">
                      <i className={cn('block h-4 w-full rounded-sm', bills.has(i) ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--background-tertiary))]', i < startIndex && 'opacity-40')} />
                      {lang === 'en' ? monthShort(m, calendar, 'en') : monthName(m, calendar, lang).slice(0, 3)}
                    </span>
                  ))}
                </span>
              )}
              <dl className="flex flex-col gap-1.5 text-sm">
                <Row a={k('perBill')} b={money(preview.perBill)} />
                <Row a={k(d.optIn ? 'assignedIn' : 'childrenIn')} b={childrenKnown ? String(children) : '—'} />
                <Row a={k('restOfYear', { from: dayLabel(d.effectiveFrom, calendar, lang), count: preview.billsLeft })} b={childrenKnown ? money(preview.restOfYear * children) : '—'} />
              </dl>
            </div>
          </div>
          {dup && (
            <div role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
              <b className="block">{k('dupTitle', { name: dup.name })}</b>
              {k('dupSub', { amount: money(dup.amount), date: dayLabel(dup.effectiveFrom, calendar, lang) })}
            </div>
          )}
          {refused && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{refused}</p>}
          {touched && Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{k('fix')}</p>}
          <div className="flex flex-wrap gap-2">
            {dup ? (
              <>
                <Button className="flex-1" onClick={() => void navigate({ to: '/configuration/fee-structures/$feeId/price', params: { feeId: dup.id } })}>{k('changeInstead')}</Button>
                <Button variant="outline" disabled={pending} onClick={() => void save(true)}>{k('addAnyway')}</Button>
              </>
            ) : (
              <Button className="flex-1" disabled={pending} onClick={() => void save()}>
                {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                {editing ? k('save') : k('add')}
              </Button>
            )}
            <Link to="/configuration/fee-structures" search={fee ? { sel: fee.id } : {}} className="inline-flex h-10 items-center rounded-lg border border-[rgb(var(--border-primary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{k('cancel')}</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{title}{sub && <span className="ml-2 text-sm font-normal text-[rgb(var(--text-tertiary))]">{sub}</span>}</h2>
      {children}
    </section>
  )
}

function Row({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-[rgb(var(--text-secondary))]">{a}</dt>
      <dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{b}</dd>
    </div>
  )
}
