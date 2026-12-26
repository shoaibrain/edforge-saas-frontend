/**
 * The five sections of New agreement: who and who pays, the term, the fees
 * it replaces, the price, and its name. Each reads and writes the page's
 * useNewAgreement state.
 */
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Check } from 'lucide-react'
import { Checkbox, DateInput, Field, Input, Textarea, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { FeeType } from '@edforge/types'
import { daysInclusive, dayLabel, termOnYear, tokenKey, type WhoToken } from '../../../lib/finance'
import { sanitizeAmountInput } from '../../../utils/amount'
import { FEE_TYPES, feeTypeLabel } from '../../shared/fee-types'
import { WhoField } from '../bill/WhoField'
import { ReadFailed, readFailed } from '../../shared/ReadFailed'
import { gradeLabelOf } from '../generate-invoice/labels'
import { TermBar } from '../agreements-shared/TermBar'
import { looksLikeBsYear, standardRate } from '../agreements/fee-rates'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { BsYearFix } from './BsYearFix'
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH, agreementDateEcho, cellKey, parseAmount } from '../agreements/wizard-types'
import type { NewAgreement } from './useNewAgreement'

type Money = (n: number) => string
const chip = (on: boolean) =>
  cn('rounded-full border px-3 py-1.5 text-sm', on ? 'border-[rgb(var(--state-warning-mark))] bg-[rgb(var(--state-warning-bg))] font-semibold text-[rgb(var(--state-warning-fg))]' : 'border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]')

function Section({ n, title, sub, children }: { n: number; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`new-agreement-${n}`} className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <h2 id={`new-agreement-${n}`} className="flex items-center gap-2.5 text-base font-semibold text-[rgb(var(--text-primary))]">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[rgb(var(--state-warning-bg))] text-xs text-[rgb(var(--state-warning-fg))]" aria-hidden="true">{n}</span>
        {title}
        <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{sub}</span>
      </h2>
      {children}
    </section>
  )
}

export function WhoSection({ m, schoolId }: { m: NewAgreement; schoolId: string }) {
  const { t } = useTranslation('payments')
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const quick: { token: WhoToken; label: string }[] = m.family && m.siblings.length > 0
    ? [{ token: { kind: 'family', familyId: m.family.id, name: m.family.name }, label: n('who.addFamily', { name: m.family.name, count: m.siblings.length }) }]
    : []
  const onWho = (tokens: WhoToken[]) => m.who.setTokens(tokens.filter((tk) => tk.kind !== 'grade').filter((tk, i, all) => all.findIndex((o) => tokenKey(o) === tokenKey(tk)) === i))
  const other = m.payerId === 'other' || m.payers.length === 0
  return (
    <Section n={1} title={n('who.title')} sub={n('who.sub')}>
      <WhoField schoolId={schoolId} tokens={m.who.tokens} onChange={onWho} families={m.who.families} grades={[]} gradeLabel={gradeLabel} quick={quick} placeholder={n('who.placeholder')} />
      {m.members.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-label={n('who.children')}>
          {m.members.map((c) => {
            const clash = m.conflicts.get(c.studentId)
            return (
              <li key={c.studentId} className="flex flex-wrap items-center gap-2">
                <b className="text-[rgb(var(--text-primary))]">{c.studentName}</b>
                {c.gradeLevel && <span className="text-[rgb(var(--text-tertiary))]">{gradeLabel(c.gradeLevel)}</span>}
                {clash ? (
                  <span className="inline-flex items-center gap-1 text-[rgb(var(--state-danger-fg))]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {n('who.clash', { until: clash.effectiveTo })}{' '}
                    <Link to="/agreements/$agreementId" params={{ agreementId: clash.agreementId }} className="font-semibold underline">{clash.title}</Link>
                  </span>
                ) : (
                  !m.conflictsLoading && !m.unchecked.has(c.studentId) && <span className="text-[rgb(var(--text-tertiary))]">{n('who.free')}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <ReadFailed reads={m.reads.summaries} title={t('loadFailed.clashes')} />
      <ReadFailed reads={[m.reads.family]} title={t('loadFailed.family')} />
      <ReadFailed reads={[m.reads.source]} title={t('loadFailed.copy')} />
      {m.family && <p className="text-sm text-[rgb(var(--text-secondary))]">{n('who.family', { name: m.family.name })}</p>}

      <div role="radiogroup" aria-label={n('payer.title')} className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{n('payer.title')}</span>
        {m.payers.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={m.payerId === p.id} onClick={() => m.pickPayer(p.id)} className={chip(m.payerId === p.id)}>
            {n('payer.contact', { name: p.name, family: p.family })}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={other} onClick={() => m.pickPayer('other')} className={chip(other)}>{n('payer.other')}</button>
      </div>
      <div className="flex flex-wrap gap-3">
        <Field className="min-w-0 flex-[1_1_220px]" controlId="new-agreement-payer" label={n('payer.name')} required error={m.tried && !m.state.payerName.trim() ? t('agreement.wizard.validation.payerRequired') : undefined}>
          <Input value={m.state.payerName} readOnly={!other} onChange={(e) => m.patch({ payerName: e.target.value })} />
        </Field>
        <Field className="min-w-0 flex-[1_1_160px]" controlId="new-agreement-phone" optionalText={t('agreementNew.optional')} label={n('payer.phone')} helperText={!other ? n('payer.fromFamily') : undefined}>
          <Input inputMode="tel" value={m.state.payerPhone} readOnly={!other} onChange={(e) => m.patch({ payerPhone: e.target.value })} />
        </Field>
        <Field className="min-w-0 flex-[1_1_220px]" controlId="new-agreement-email" optionalText={t('agreementNew.optional')} label={n('payer.email')}>
          <Input type="email" value={m.state.payerEmail} readOnly={!other} onChange={(e) => m.patch({ payerEmail: e.target.value })} />
        </Field>
      </div>
    </Section>
  )
}

export function TermSection({ m, calendarSystem, lang }: { m: NewAgreement; calendarSystem?: string; lang: 'en' | 'ne' }) {
  const { t } = useTranslation('payments')
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  const settings = useFinanceSettings()
  const day = (iso: string) => dayLabel(iso, m.kind, lang)
  const { effectiveFrom: from, effectiveTo: to } = m.state
  const dated = !!from && !!to && from < to
  const bar = dated && m.year ? termOnYear(from, to, m.year.startDate.slice(0, 10), m.kind, m.today) : null
  return (
    <Section n={2} title={n('term.title')} sub={n('term.sub')}>
      <ReadFailed reads={[m.reads.year, m.reads.terms]} title={t('loadFailed.terms')} />
      {m.choices.length > 0 && (
        <div role="radiogroup" aria-label={n('term.choices')} className="flex flex-wrap gap-2">
          {m.choices.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={m.termId === c.id} onClick={() => m.pickTerm(c.id)} className={chip(m.termId === c.id)}>
              <b className="block">{n(`term.${c.kind}`, { name: c.name })}</b>
              <span className="text-xs">{day(c.from)} – {day(c.to)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {(['effectiveFrom', 'effectiveTo'] as const).map((f) => (
          <div key={f} className="min-w-0 flex-[1_1_220px]">
            <DateInput id={`new-agreement-${f}`} label={n(f === 'effectiveFrom' ? 'term.starts' : 'term.ends')} value={m.state[f]} onChange={(iso) => m.setDate(f, iso)} calendarSystem={calendarSystem} today={m.today} error={m.dateErrors[f]} />
            {m.state[f] && !m.dateErrors[f] && (
              <p data-testid={`agreement-${f}-echo`} className="mt-1 text-xs tabular-nums text-[rgb(var(--text-tertiary))]">{agreementDateEcho(t, m.state[f], settings)}</p>
            )}
            {m.state[f] && m.dateErrors[f] && looksLikeBsYear(m.state[f]) && <BsYearFix iso={m.state[f]} onUse={(ad) => m.setDate(f, ad)} />}
          </div>
        ))}
      </div>
      {bar && <TermBar term={bar} tone="draft" size="lg" label={n('term.bar', { from: day(from), to: day(to) })} />}
      {dated && <p className="text-sm text-[rgb(var(--text-secondary))]">{n('term.days', { count: daysInclusive(from, to) })}</p>}
      {m.dateWarning && (
        <div className="rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
          <p>{t('agreement.wizard.terms.dateWarning')}</p>
          <Checkbox id="new-agreement-ack" size="sm" className="mt-1.5" checked={m.state.acknowledgeDateWarning} onChange={(e) => m.patch({ acknowledgeDateWarning: e.target.checked })} label={t('agreement.wizard.terms.acknowledgeDateWarning')} />
        </div>
      )}
    </Section>
  )
}

export function FeesSection({ m, money }: { m: NewAgreement; money: Money }) {
  const { t } = useTranslation('payments')
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  const grades = m.members.map((c) => c.gradeLevel).filter((g): g is string => !!g)
  const toggle = (ft: FeeType) => {
    const on = m.state.coveredFeeTypes.includes(ft)
    m.patch({ coveredFeeTypes: on ? m.state.coveredFeeTypes.filter((x) => x !== ft) : [...m.state.coveredFeeTypes, ft] })
  }
  return (
    <Section n={3} title={n('fees.title')} sub={n('fees.sub')}>
      <ReadFailed reads={[m.reads.structures]} title={t('loadFailed.fees')} />
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3" hidden={readFailed(m.reads.structures)}>
        {FEE_TYPES.map((ft) => {
          const rate = standardRate(m.structures, ft, grades)
          const on = m.state.coveredFeeTypes.includes(ft)
          const off = rate.taxed && !on
          const term = m.price.standard.students.reduce((sum, s) => sum + s.lines.filter((l) => l.feeType === ft).reduce((x, l) => x + l.amount, 0), 0)
          const sub = rate.taxed
            ? n('fees.taxed')
            : rate.amounts.length === 0
              ? n('fees.none')
              : term > 0
                ? n('fees.term', { amount: money(term) })
                : rate.frequency
                  ? n('fees.rate', { amount: money(rate.amounts[0]), every: t(`agreement.wizard.frequency.${rate.frequency}`) })
                  : n('fees.from', { amount: money(rate.amounts[0]) })
          return (
            <button
              key={ft}
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-disabled={off}
              onClick={() => { if (!off) toggle(ft) }}
              className={cn(
                'flex flex-col gap-1 rounded-xl border p-3 text-left text-sm text-[rgb(var(--text-secondary))]',
                on ? 'border-[rgb(var(--state-warning-mark))] bg-[rgb(var(--state-warning-bg)/0.6)]' : 'border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]',
                off && 'cursor-not-allowed opacity-60',
              )}
            >
              <b className="flex items-center justify-between gap-2 text-[rgb(var(--text-primary))]">
                {feeTypeLabel(t, ft)}
                <span className={cn('flex h-4 w-4 flex-none items-center justify-center rounded border', on ? 'border-[rgb(var(--state-warning-fg))] bg-[rgb(var(--state-warning-fg))] text-[rgb(var(--background-primary))]' : 'border-[rgb(var(--border-primary))]')} aria-hidden="true">
                  {on && <Check className="h-3 w-3" />}
                </span>
              </b>
              <span>{sub}</span>
            </button>
          )
        })}
      </div>
      {m.taxedFees.length > 0 && (
        <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{t('agreement.form.summary.taxedError', { fees: m.taxedFees.map((ft) => feeTypeLabel(t, ft)).join(', '), count: m.taxedFees.length })}</p>
      )}
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{n('fees.estimate')}</p>
    </Section>
  )
}

export function PriceSection({ m, money, currency }: { m: NewAgreement; money: Money; currency: string }) {
  const { t } = useTranslation('payments')
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  const fixed = m.state.agreementType === 'fixed_total'
  const offText = (off: number, percent: number | null, standard: number) =>
    !(standard > 0) ? '—' : off <= 0 ? n('price.atStandard') : n('price.off', { amount: money(off), percent })
  return (
    <Section n={4} title={n('price.title')} sub={n('price.sub')}>
      <div role="radiogroup" aria-label={n('price.model')} className="flex flex-wrap gap-2">
        <button type="button" role="radio" aria-checked={fixed} onClick={() => m.patch({ agreementType: 'fixed_total' })} className={chip(fixed)}>{n('price.family')}</button>
        <button type="button" role="radio" aria-checked={!fixed} onClick={() => m.patch({ agreementType: 'per_student' })} className={chip(!fixed)}>{n('price.perChild')}</button>
      </div>
      {fixed && (
        <div className="flex flex-wrap items-end gap-3">
          <Field className="w-full max-w-72" controlId="new-agreement-total" label={n('price.total')} required error={m.tried && !(parseAmount(m.state.totalAmount) > 0) ? t('agreement.wizard.validation.totalRequired') : undefined}>
            <Input inputMode="decimal" prefix={currency} value={m.state.totalAmount} onChange={(e) => m.patch({ totalAmount: sanitizeAmountInput(e.target.value, m.state.totalAmount) })} />
          </Field>
          <div role="radiogroup" aria-label={n('price.split')} className="flex flex-wrap gap-2 pb-1">
            {(['standard', 'equal', 'hand'] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={m.split === s} onClick={() => m.setSplit(s)} className={chip(m.split === s)}>{n(`price.split_${s}`)}</button>
            ))}
          </div>
        </div>
      )}
      {m.members.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[rgb(var(--text-tertiary))]">
                <th className="py-2 pr-3 font-medium">{n('price.child')}</th>
                <th className="py-2 pr-3 text-right font-medium">{n('price.standard')}</th>
                {fixed ? <th className="py-2 pr-3 text-right font-medium">{n('price.agreed')}</th> : m.state.coveredFeeTypes.map((ft) => <th key={ft} className="py-2 pr-3 text-right font-medium">{feeTypeLabel(t, ft)}</th>)}
                <th className="py-2 text-right font-medium">{n('price.offHead')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
              {m.members.map((c) => {
                const row = m.price.children.find((x) => x.studentId === c.studentId)!
                const std = m.price.standard.students.find((s) => s.studentId === c.studentId)
                return (
                  <tr key={c.studentId}>
                    <td className="py-2 pr-3">
                      <b className="block text-[rgb(var(--text-primary))]">{c.studentName}</b>
                      <span className="text-xs text-[rgb(var(--text-tertiary))]">{row.noStandard ? n('price.noStandard') : std?.lines.map((l) => l.name).join(', ')}</span>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row.standard > 0 ? money(row.standard) : '—'}</td>
                    {fixed ? (
                      <td className="py-2 pr-3 text-right">
                        {m.split === 'hand' ? (
                          <Input aria-label={n('price.shareOf', { name: c.studentName })} inputMode="decimal" className="text-right" value={m.state.allocation[c.studentId] ?? ''} onChange={(e) => m.patch({ allocation: { ...m.state.allocation, [c.studentId]: sanitizeAmountInput(e.target.value, m.state.allocation[c.studentId] ?? '') } })} />
                        ) : (
                          <span className="font-semibold tabular-nums">{money(row.agreed)}</span>
                        )}
                      </td>
                    ) : (
                      m.state.coveredFeeTypes.map((ft) => {
                        const key = cellKey(c.studentId, ft)
                        const stdLine = std?.lines.find((l) => l.feeType === ft)
                        return (
                          <td key={ft} className="py-2 pr-3">
                            <Input aria-label={`${c.studentName} · ${feeTypeLabel(t, ft)}`} inputMode="decimal" className="text-right" placeholder={stdLine ? String(stdLine.amount) : undefined} invalid={m.tried && !(parseAmount(m.state.cells[key]) > 0)} value={m.state.cells[key] ?? ''} onChange={(e) => m.patch({ cells: { ...m.state.cells, [key]: sanitizeAmountInput(e.target.value, m.state.cells[key] ?? '') } })} />
                          </td>
                        )
                      })
                    )}
                    <td className="py-2 text-right tabular-nums text-[rgb(var(--text-secondary))]">{offText(row.off, row.percent, row.standard)}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[rgb(var(--border-primary))] font-semibold text-[rgb(var(--text-primary))]">
                <td className="py-2 pr-3">{n('price.whole')}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{m.price.standardTotal > 0 ? money(m.price.standardTotal) : '—'}</td>
                <td className="py-2 pr-3 text-right tabular-nums" colSpan={fixed ? 1 : Math.max(1, m.state.coveredFeeTypes.length)}>{money(m.price.agreedTotal)}</td>
                <td className="py-2 text-right tabular-nums">{offText(m.price.off, m.price.percent, m.price.standardTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{n('price.parts')}</p>
    </Section>
  )
}

export function NameSection({ m }: { m: NewAgreement }) {
  const { t } = useTranslation('payments')
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  return (
    <Section n={5} title={n('name.title')} sub="">
      <Field controlId="new-agreement-title" optionalText={t('agreementNew.optional')} label={n('name.name')} helperText={n('name.hint', { name: m.state.title.trim() || m.suggestion || '…' })}>
        <Input value={m.state.title} placeholder={m.suggestion} maxLength={MAX_TITLE_LENGTH} onChange={(e) => m.patch({ title: e.target.value })} />
      </Field>
      <Field controlId="new-agreement-notes" optionalText={t('agreementNew.optional')} label={n('name.notes')}>
        <Textarea value={m.state.notes} maxLength={MAX_NOTES_LENGTH} rows={2} onChange={(e) => m.patch({ notes: e.target.value })} />
      </Field>
    </Section>
  )
}
