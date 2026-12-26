/**
 * The right of New agreement: the letter as the family reads it, the checks
 * the server runs, and Approve and start (TenantAdmin) or Save as draft.
 */
import { useState } from 'react'
import { Check, Circle, FileText, Loader2 } from 'lucide-react'
import { Button, ConfirmSheet, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { AGREEMENT_MAX_TERM_DAYS } from '@aibrains/shared-types'
import { backendPending } from '../../../lib/backend-pending'
import { daysInclusive, dayLabel } from '../../../lib/finance'
import { feeTypeLabel } from '../../shared/fee-types'
import { gradeLabelOf } from '../generate-invoice/labels'
import type { NewAgreement } from './useNewAgreement'

export function NewAgreementSide({ m, money, lang }: { m: NewAgreement; money: (n: number) => string; lang: 'en' | 'ne' }) {
  const { t } = useTranslation('payments')
  const [confirmApprove, setConfirmApprove] = useState(false)
  const n = (key: string, o?: Record<string, unknown>) => t(`agreementNew.${key}`, o)
  const day = (iso: string) => dayLabel(iso, m.kind, lang)
  const { state, price } = m
  const dated = !!state.effectiveFrom && !!state.effectiveTo && state.effectiveFrom < state.effectiveTo
  const termOk = dated && !m.dateErrors.effectiveFrom && !m.dateErrors.effectiveTo
  const fees = state.coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ')
  const kids = m.members.map((c) => (c.gradeLevel ? `${c.studentName.split(' ')[0]} (${gradeLabelOf(c.gradeLevel, t)})` : c.studentName.split(' ')[0])).join(', ')
  const fixed = state.agreementType === 'fixed_total'
  const sharesOk = m.members.length > 0 && price.agreedTotal > 0 && (fixed
    ? Math.abs(price.children.reduce((x, c) => x + c.agreed, 0) - price.agreedTotal) <= 0.01 && price.children.every((c) => c.agreed > 0)
    : price.children.every((c) => c.agreed > 0))

  const checks = [
    { ok: m.members.length > 0, label: m.members.length > 0 ? t('agreement.form.summary.students', { count: m.members.length }) : t('agreement.form.summary.noStudents') },
    { ok: !!state.payerName.trim(), label: state.payerName.trim() ? n('checks.payer', { name: state.payerName.trim() }) : n('checks.noPayer') },
    { ok: termOk, label: termOk ? t('agreement.form.summary.term', { count: daysInclusive(state.effectiveFrom, state.effectiveTo), max: AGREEMENT_MAX_TERM_DAYS }) : t('agreement.form.summary.termPending') },
    { ok: state.coveredFeeTypes.length > 0 && m.taxedFees.length === 0, label: state.coveredFeeTypes.length > 0 ? t('agreement.form.summary.noTax', { fees, count: state.coveredFeeTypes.length }) : t('agreement.form.summary.noFees') },
    { ok: sharesOk, label: fixed ? t('agreement.form.summary.sharesAddUp', { total: money(price.agreedTotal) }) : t('agreement.form.summary.everyPrice') },
    { ok: m.members.length > 0 && !m.conflictsLoading && m.unchecked.size === 0 && m.conflicts.size === 0, label: t('agreement.form.summary.noClash') },
  ]

  return (
    <aside aria-label={n('side.label')} className="flex max-w-full flex-[1_1_340px] flex-col gap-3 lg:sticky lg:top-4">
      <article aria-label={n('letter.label')} className="rounded-2xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-5 text-sm text-[rgb(var(--text-secondary))]">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-[rgb(var(--text-primary))]">{n('letter.title')}</h2>
          <Button size="sm" variant="outline" onClick={() => backendPending(t('agreementPage.actions.letterPending'), ['GET /finance/schools/:s/agreements/:id/letter/pdf · agreement letter (edforge#1491)'])}>
            <FileText className="mr-1 h-4 w-4" aria-hidden="true" />
            {t('agreementPage.actions.letter')}
          </Button>
        </div>
        <p className="mt-2">
          {n('letter.between', {
            payer: state.payerName.trim() || '…',
            kids: kids || '…',
            from: dated ? day(state.effectiveFrom) : '…',
            to: dated ? day(state.effectiveTo) : '…',
          })}
        </p>
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between gap-3"><dt>{n('letter.replaces')}</dt><dd className="text-right font-medium text-[rgb(var(--text-primary))]">{fees || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt>{n('letter.standard')}</dt><dd className="tabular-nums line-through">{price.standardTotal > 0 ? money(price.standardTotal) : '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="font-semibold text-[rgb(var(--text-primary))]">{n('letter.agreed')}</dt><dd className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(price.agreedTotal)}</dd></div>
          {m.members.map((c) => (
            <div key={c.studentId} className="flex justify-between gap-3 pl-3 text-xs"><dt>{c.studentName.split(' ')[0]}</dt><dd className="tabular-nums">{money(price.children.find((x) => x.studentId === c.studentId)?.agreed ?? 0)}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-xs">{n('letter.terms')}</p>
        <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-[rgb(var(--text-tertiary))]">
          <span className="border-t border-[rgb(var(--border-primary))] pt-1">{n('letter.forSchool')}</span>
          <span className="border-t border-[rgb(var(--border-primary))] pt-1">{state.payerName.trim() || n('letter.payer')}</span>
        </div>
      </article>

      <section className="rounded-2xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <ul className="py-2" aria-label={t('agreement.form.summary.checks')}>
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-2.5 px-4 py-1.5 text-sm">
              <span className={cn('mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full', c.ok ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-tertiary))]')} aria-hidden="true">
                {c.ok ? <Check className="h-3 w-3" /> : <Circle className="h-3.5 w-3.5" />}
              </span>
              <span className={c.ok ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]'}>{c.label}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
          <Button type="button" variant={m.isTenantAdmin ? 'outline' : 'primary'} className="w-full" onClick={() => m.save(false)} disabled={m.saving || !m.canManage}>
            {m.saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {n('side.draft')}
          </Button>
          {m.isTenantAdmin && (
            <Button
              type="button"
              className="w-full"
              onClick={() => {
                if (m.errors.length > 0) {
                  m.save(true)
                  return
                }
                setConfirmApprove(true)
              }}
              disabled={m.saving || !m.canManage}
            >
              {m.saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {n('side.approve')}
            </Button>
          )}
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{n(m.isTenantAdmin ? 'side.adminNote' : 'side.officeNote')}</p>
          {m.tried && m.errors.length > 0 && (
            <div role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
              <p className="font-semibold">{t('agreement.form.summary.fix', { count: m.errors.length })}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{m.errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
        </div>
      </section>
      <ConfirmSheet
        open={confirmApprove}
        onCancel={() => setConfirmApprove(false)}
        onConfirm={() => {
          setConfirmApprove(false)
          m.save(true)
        }}
        title={n('side.confirmTitle')}
        body={n('side.confirmBody')}
        confirmLabel={n('side.confirmAction')}
        cancelLabel={n('side.cancel')}
        busy={m.saving}
      />
    </aside>
  )
}
