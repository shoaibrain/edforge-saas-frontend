/**
 * Change terms (Wave 2, G5).
 *
 * Route: /finance/agreements/:agreementId/change. From when, what changes
 * (children, fees, the price for what is still to bill), version 1 against
 * version 2, what happens to issued invoices (nothing) and the next bills,
 * and why. On an active agreement the PATCH writes version N+1 and
 * supersedes the old one at once; on a draft it edits in place. A change
 * from a day that already has bills waits on edforge#1489.
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { ArrowRight, Check, Loader2, X } from 'lucide-react'
import { Button, DateInput, Input, Skeleton, Textarea, buttonVariants, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useIsTenantAdmin } from '@edforge/abac'
import { useCurrency } from '@edforge/types/use-currency'
import type { AgreementDetail, FeeType } from '@edforge/types'
import { useAgreement, useFeeStructures, useUpdateAgreement } from '@edforge/finance-services'
import { calendarKind, dayLabel, type WhoToken } from '../../../lib/finance'
import { backendPending } from '../../../lib/backend-pending'
import { extractApiErrorCode, extractApiMessage, extractValidationErrors } from '../../../lib/api-validation-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { sanitizeAmountInput } from '../../../utils/amount'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { FEE_TYPES, feeTypeLabel } from '../../../components/shared/fee-types'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { WhoField } from '../../../components/billing/bill/WhoField'
import { standardRate } from '../../../components/billing/agreements/fee-rates'
import { cellKey } from '../../../components/billing/agreements/wizard-types'
import { MIN_CHANGE_REASON, changeDto, changeView, draftOf, termsVersionOf, type ChangeDraft } from '../../../components/billing/agreement-change/change-model'
import { NoAccess } from '@edforge/ui'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { ReadFailed, readFailed } from '../../../components/shared/ReadFailed'

const PENDING = 'PATCH /finance/schools/:s/agreements/:id · version 2 from a chosen day, or saved for approval (edforge#1489, edforge#1492)' as const

export default function ChangeTermsPage() {
  const { agreementId } = useParams({ strict: false }) as { agreementId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { t } = useTranslation('payments')
  const can = useCanMoney(schoolId)
  const { data, isLoading } = useAgreement(schoolId, agreementId)
  if (!can('bill-students')) return <NoAccess />
  if (isLoading || !data) {
    return <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true"><Skeleton className="h-8 w-80" /><Skeleton className="h-64 w-full" /></div>
  }
  const detail = data as AgreementDetail
  if (detail.status !== 'active' && detail.status !== 'draft') {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('agreementChange.ended')}</p>
        <Link to="/agreements/$agreementId" params={{ agreementId }} className={cn(buttonVariants({ variant: 'outline' }), 'mt-4')}>{t('agreementChange.back')}</Link>
      </div>
    )
  }
  return <ChangeTerms key={`${detail.id}:${detail.version}`} detail={detail} schoolId={schoolId} />
}

function ChangeTerms({ detail, schoolId }: { detail: AgreementDetail; schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const c = (key: string, o?: Record<string, unknown>) => t(`agreementChange.${key}`, o)
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (v: number) => format(v, { decimals: Math.round(v * 100) % 100 === 0 ? 0 : 2 })
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const kind = calendarKind(settings.calendarSystem)
  const day = (iso: string) => dayLabel(iso, kind, lang)
  const today = useSchoolToday()
  const isTenantAdmin = useIsTenantAdmin()
  const feesRead = useFeeStructures(schoolId)
  const structures = feesRead.data ?? []
  const update = useUpdateAgreement(schoolId)
  const isDraft = detail.status === 'draft'
  const fixed = detail.terms.agreementType === 'fixed_total'

  const [draft, setDraft] = useState<ChangeDraft>(() => draftOf(detail, today))
  const [added, setAdded] = useState<Extract<WhoToken, { kind: 'student' }>[]>([])
  const [tried, setTried] = useState(false)
  const patch = (p: Partial<ChangeDraft>) => setDraft((d) => ({ ...d, ...p }))

  const people = useMemo(() => {
    const m = new Map<string, { name: string; grade?: string }>()
    for (const s of detail.students ?? []) m.set(s.studentId, { name: s.name ?? c('aChild'), grade: s.gradeLevel })
    for (const a of added) m.set(a.studentId, { name: a.name, grade: a.grade })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.students, added])
  const grades = new Map([...people].map(([id, p]) => [id, p.grade]))
  const view = changeView(detail, draft, structures, grades, kind, today)
  const tv = termsVersionOf(detail)
  const next = tv + 1

  const addChild = (tokens: WhoToken[]) => {
    const fresh = tokens.filter((tk): tk is Extract<WhoToken, { kind: 'student' }> => tk.kind === 'student' && !draft.studentIds.includes(tk.studentId))
    if (fresh.length === 0) return
    setAdded((a) => [...a, ...fresh])
    patch({ studentIds: [...draft.studentIds, ...fresh.map((f) => f.studentId)] })
  }
  const removeChild = (id: string) => patch({ studentIds: draft.studentIds.filter((x) => x !== id) })
  const toggleFee = (ft: FeeType) => patch({ feeTypes: draft.feeTypes.includes(ft) ? draft.feeTypes.filter((x) => x !== ft) : [...draft.feeTypes, ft] })
  const grade = (id: string) => (people.get(id)?.grade ? gradeLabelOf(people.get(id)!.grade!, t) : '')

  const save = async () => {
    setTried(true)
    // Standard fees decide the split and which fees are taxed.
    if (readFailed(feesRead) || view.blocks.length > 0) return
    if (view.action === 'pending' || (!isDraft && !isTenantAdmin)) {
      backendPending(c('pending'), [PENDING], { everyClick: true })
      return
    }
    try {
      const result = await update.mutateAsync({ agreementId: detail.id, data: changeDto(detail, draft, view) })
      toast.success(isDraft ? c('savedDraft') : c('approved', { version: next }))
      void navigate({ to: '/agreements/$agreementId', params: { agreementId: result.id } })
    } catch (err) {
      const code = extractApiErrorCode(err)
      const validation = extractValidationErrors(err)
      showErrorToast(
        code === 'AGREEMENT_VERSION_TOO_LARGE' ? c('errors.tooLarge')
          : code === 'AGREEMENT_REVERSION_AFTER_BILLING' ? c('errors.afterBilling')
          : code === 'CONCURRENT_UPDATE' ? c('errors.concurrent')
            : code === 'AGREEMENT_OVERLAP' ? t('agreement.wizard.overlapConflict')
              : validation.length > 0 ? validation.map((v) => v.message).join(' · ')
                : (financeErrorMessage(err, t) ?? extractApiMessage(err) ?? c('errors.failed')),
        err,
      )
    }
  }

  const blockLine = view.blocks.length === 0
    ? c(view.action === 'pending' ? 'ready.pending' : isDraft ? 'ready.draft' : isTenantAdmin ? 'ready.now' : 'ready.ask')
    : c(`block.${view.blocks[0]}`)
  const delta = view.restV2 - view.restV1
  const deltaLine = Math.abs(delta) < 0.01
    ? c('effects.same', { amount: money(view.restV1) })
    : c(delta < 0 ? 'effects.less' : 'effects.more', { amount: money(view.restV2), was: money(view.restV1), diff: money(Math.abs(delta)) })
  const issued = (detail.relatedInvoices ?? []).filter((i) => i.status !== 'draft' && i.status !== 'cancelled').length
  const radio = (on: boolean) => cn('rounded-lg border p-3 text-left text-sm', on ? 'border-[rgb(var(--state-warning-mark))] bg-[rgb(var(--state-warning-bg)/0.6)]' : 'border-[rgb(var(--border-primary))]')
  const section = 'flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-4'

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <nav aria-label={c('crumbs')} className="text-sm text-[rgb(var(--text-tertiary))]">
        <Link to="/agreements" className="hover:text-[rgb(var(--text-primary))]">{t('agreementPage.back')}</Link>
        <span aria-hidden="true"> › </span>
        <Link to="/agreements/$agreementId" params={{ agreementId: detail.id }} className="hover:text-[rgb(var(--text-primary))]">{detail.title}</Link>
        <span aria-hidden="true"> › </span>
        <span>{c('title')}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
            {c('title')} <span className="text-base font-medium text-[rgb(var(--text-secondary))]">{isDraft ? c('draftNote') : c('versions', { from: tv, to: next })}</span>
          </h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            {c('lede', { title: detail.title, payer: detail.payer.name, from: day(detail.effectiveFrom), to: day(detail.effectiveTo) })}
          </p>
        </div>
        <Link to="/agreements/$agreementId" params={{ agreementId: detail.id }} className={buttonVariants({ variant: 'outline' })}>{c('back')}</Link>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          {!isDraft && (
            <section aria-labelledby="change-from" className={section}>
              <h2 id="change-from" className="text-base font-semibold text-[rgb(var(--text-primary))]">{c('from.title')}</h2>
              <div role="radiogroup" aria-labelledby="change-from" className="grid gap-2 sm:grid-cols-2">
                <button type="button" role="radio" aria-checked={draft.from === 'next'} onClick={() => patch({ from: 'next' })} className={radio(draft.from === 'next')}>
                  <b className="block text-[rgb(var(--text-primary))]">{c('from.next')}</b>
                  <span className="text-[rgb(var(--text-secondary))]">{c('from.nextSub', { count: issued, version: tv })}</span>
                </button>
                <button type="button" role="radio" aria-checked={draft.from === 'date'} onClick={() => patch({ from: 'date' })} className={radio(draft.from === 'date')}>
                  <b className="block text-[rgb(var(--text-primary))]">{c('from.date')}</b>
                  <span className="text-[rgb(var(--text-secondary))]">{c('from.dateSub')}</span>
                </button>
              </div>
              {draft.from === 'date' && (
                <div className="max-w-xs">
                  <DateInput id="change-from-date" label={c('from.day')} value={draft.fromDate} onChange={(iso) => patch({ fromDate: iso })} calendarSystem={settings.calendarSystem} today={today} max={detail.effectiveTo} error={tried && view.blocks.includes('date') ? c('block.date') : undefined} />
                  {view.billedAfter > 0 && <p className="mt-1 text-xs text-[rgb(var(--state-warning-fg))]">{c('from.billedAfter', { count: view.billedAfter })}</p>}
                </div>
              )}
            </section>
          )}

          <section aria-labelledby="change-what" className={section}>
            <h2 id="change-what" className="text-base font-semibold text-[rgb(var(--text-primary))]">
              {c('what.title')} <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{c('what.sub')}</span>
            </h2>
            <ReadFailed reads={[feesRead]} title={t('loadFailed.fees')} />
            <div role="group" aria-label={c('what.fees')} className="flex flex-wrap gap-2">
              {FEE_TYPES.filter((ft) => draft.feeTypes.includes(ft) || !standardRate(structures, ft, []).taxed).map((ft) => {
                const on = draft.feeTypes.includes(ft)
                return (
                  <button key={ft} type="button" aria-pressed={on} onClick={() => toggleFee(ft)} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm', on ? 'border-[rgb(var(--state-warning-mark))] bg-[rgb(var(--state-warning-bg))] font-semibold text-[rgb(var(--state-warning-fg))]' : 'border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))]')}>
                    {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {feeTypeLabel(t, ft)}
                  </button>
                )
              })}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[rgb(var(--text-tertiary))]">
                    <th className="py-2 pr-3 font-medium">{c('what.child')}</th>
                    <th className="py-2 pr-3 text-right font-medium">{c('what.billed')}</th>
                    {fixed
                      ? <th className="py-2 pr-3 text-right font-medium">{c('what.share', { version: next })}</th>
                      : draft.feeTypes.map((ft) => <th key={ft} className="py-2 pr-3 text-right font-medium">{feeTypeLabel(t, ft)}</th>)}
                    <th className="py-2"><span className="sr-only">{c('what.remove')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
                  {view.children.map((row) => (
                    <tr key={row.studentId}>
                      <td className="py-2 pr-3"><b className="block text-[rgb(var(--text-primary))]">{people.get(row.studentId)?.name}</b><span className="text-xs text-[rgb(var(--text-tertiary))]">{grade(row.studentId)}</span></td>
                      <td className="py-2 pr-3 text-right tabular-nums">{money(row.billed)}</td>
                      {fixed ? (
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {row.locked && <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{c('what.locked')}</span>}
                          <b>{money(row.restV2)}</b>
                          {Math.abs(row.restV2 - row.restV1) > 0.01 && <span className="block text-xs text-[rgb(var(--text-tertiary))] line-through">{money(row.restV1)}</span>}
                        </td>
                      ) : (
                        draft.feeTypes.map((ft) => {
                          const k = cellKey(row.studentId, ft)
                          return (
                            <td key={ft} className="py-2 pr-3">
                              <Input aria-label={`${people.get(row.studentId)?.name} · ${feeTypeLabel(t, ft)}`} inputMode="decimal" className="text-right" invalid={tried && !((draft.cells[k] ?? 0) > 0)} value={draft.cells[k] !== undefined ? String(draft.cells[k]) : ''} onChange={(e) => patch({ cells: { ...draft.cells, [k]: Number(sanitizeAmountInput(e.target.value, String(draft.cells[k] ?? ''))) || 0 } })} />
                            </td>
                          )
                        })
                      )}
                      <td className="py-2 text-right">
                        <button type="button" onClick={() => removeChild(row.studentId)} aria-label={c('what.removeOne', { name: people.get(row.studentId)?.name })} className="grid h-7 w-7 place-items-center rounded-full text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]">
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!fixed && view.children.some((r) => r.billed > 0) && <p className="text-xs text-[rgb(var(--state-warning-fg))]">{c('what.perStudentBilled')}</p>}
            <WhoField schoolId={schoolId} tokens={[]} onChange={addChild} grades={[]} gradeLabel={(g) => gradeLabelOf(g, t)} quick={[]} placeholder={c('what.add')} />
            {fixed && (
              <div className="max-w-72">
                <label htmlFor="change-rest" className="mb-1 block text-sm font-semibold text-[rgb(var(--text-primary))]">{c('what.rest')}</label>
                <Input id="change-rest" inputMode="decimal" disabled={view.open === 0} prefix={settings.currency} value={draft.rest ? String(draft.rest) : ''} onChange={(e) => patch({ rest: Number(sanitizeAmountInput(e.target.value, String(draft.rest || ''))) || 0 })} />
                <p className="mt-1 text-xs text-[rgb(var(--text-tertiary))]">{view.open === 0 ? c('what.restNone') : c('what.restSub', { amount: money(view.restV1) })}</p>
              </div>
            )}
          </section>

          <section aria-labelledby="change-compare" className={section}>
            <h2 id="change-compare" className="text-base font-semibold text-[rgb(var(--text-primary))]">{c('compare.title', { from: tv, to: next })} <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{c('compare.sub')}</span></h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { head: c('compare.v1', { version: tv }), fees: detail.coveredFeeTypes, ids: detail.studentIds, rest: view.restV1, total: view.totalV1 },
                { head: c('compare.v2', { version: next }), fees: draft.feeTypes, ids: draft.studentIds, rest: view.restV2, total: view.totalV2 },
              ].map((v) => (
                <dl key={v.head} className="space-y-1 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] p-4 text-sm">
                  <dt className="font-semibold text-[rgb(var(--text-primary))]">{v.head}</dt>
                  <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('compare.replaces')}</dt><dd className="text-right">{v.fees.map((ft) => feeTypeLabel(t, ft)).join(', ') || '—'}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('compare.children')}</dt><dd className="text-right">{v.ids.map((id) => people.get(id)?.name.split(' ')[0]).join(' · ')}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('compare.rest')}</dt><dd className="font-semibold tabular-nums">{money(v.rest)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('compare.total')}</dt><dd className="tabular-nums">{money(v.total)}</dd></div>
                </dl>
              ))}
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{c('compare.standard', { amount: view.standardRest > 0 ? money(view.standardRest) : '—' })}</p>
          </section>

          <ul className="space-y-2 text-sm text-[rgb(var(--text-secondary))]">
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" /><span>{c('effects.issued', { count: issued, version: tv })}</span></li>
            <li className="flex gap-2"><ArrowRight className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-info-fg))]" aria-hidden="true" /><b className="text-[rgb(var(--text-primary))]">{c('effects.next', { version: next })} {deltaLine}</b></li>
            {!isDraft && <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" /><span>{c('effects.history', { from: tv, to: next })}</span></li>}
          </ul>

          <section className={section}>
            <label htmlFor="change-why" className="text-base font-semibold text-[rgb(var(--text-primary))]">{c('why.title')} <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{c('why.sub')}</span></label>
            <Textarea id="change-why" rows={2} maxLength={200} value={draft.why} onChange={(e) => patch({ why: e.target.value })} aria-describedby="change-why-hint" />
            <p id="change-why-hint" className="text-xs text-[rgb(var(--text-tertiary))]">{c('why.hint', { min: MIN_CHANGE_REASON })}</p>
          </section>
        </div>

        <aside aria-label={c('side')} className="flex max-w-full flex-[1_1_300px] flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-4 lg:sticky lg:top-4">
          <h2 className="text-base font-semibold text-[rgb(var(--text-primary))]">{isDraft ? c('sideDraft') : c('sideTitle', { version: next })}</h2>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('compare.total')} · v{tv}</dt><dd className="tabular-nums">{money(view.totalV1)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="font-semibold text-[rgb(var(--text-primary))]">{c('compare.total')} · v{next}</dt><dd className="font-semibold tabular-nums">{money(view.totalV2)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-tertiary))]">{c('against')}</dt><dd className="tabular-nums">{view.offV2.percent === null || !(view.standardRest > 0) ? '—' : view.offV2.off > 0 ? t('agreementNew.price.off', { amount: money(view.offV2.off), percent: view.offV2.percent }) : t('agreementNew.price.atStandard')}</dd></div>
          </dl>
          <p className="text-sm text-[rgb(var(--text-tertiary))]" role="status">{blockLine}</p>
          <Button onClick={() => void save()} disabled={update.isPending || readFailed(feesRead) || (tried && view.blocks.length > 0)}>
            {update.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {isDraft ? c('saveDraft') : isTenantAdmin ? c('approve', { version: next }) : c('askApprove')}
          </Button>
          {!isDraft && <p className="text-xs text-[rgb(var(--text-tertiary))]">{c(isTenantAdmin ? 'note.admin' : 'note.office', { version: tv })}</p>}
        </aside>
      </div>
    </div>
  )
}
