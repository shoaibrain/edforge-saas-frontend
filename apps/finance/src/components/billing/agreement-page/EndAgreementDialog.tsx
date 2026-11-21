/**
 * End an agreement cleanly: pick when, settle what it left open, say why.
 * Nothing changes until the last button. The checklist reads the live
 * agreement, so a payment taken or an invoice settled in another tab clears
 * its line when the page refetches.
 */
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, ArrowRight, Check, Clock, Loader2 } from 'lucide-react'
import { Button, DateInput, Textarea, buttonVariants, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { AgreementDetail } from '@edforge/types'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import { MIN_END_REASON, endPlan, type AheadChoice, type EndPlan, type EndWhen } from './end-model'

const REASONS = ['left', 'mistake', 'qualifies'] as const

export interface EndAgreementRequest {
  when: EndWhen
  endsOn: string | null
  ahead: AheadChoice | null
  reason: string
  plan: EndPlan
}

export function EndAgreementDialog({
  detail,
  today,
  calendar,
  calendarSystem,
  lang,
  money,
  isPending,
  onEnd,
  onClose,
}: {
  detail: AgreementDetail
  today: string
  calendar: CalendarKind
  calendarSystem?: string
  lang: 'en' | 'ne'
  money: (n: number) => string
  isPending: boolean
  onEnd: (req: EndAgreementRequest) => void
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const e = (key: string, o?: Record<string, unknown>) => t(`agreementEnd.${key}`, o)
  const day = (iso: string) => dayLabel(iso, calendar, lang)
  const startsLater = detail.effectiveFrom > today
  const [when, setWhen] = useState<EndWhen>('date')
  const [endsOn, setEndsOn] = useState(startsLater ? detail.effectiveFrom : today < detail.effectiveTo ? today : detail.effectiveFrom)
  const [ahead, setAhead] = useState<AheadChoice | null>(null)
  const [reason, setReason] = useState('')

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !isPending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPending, onClose])

  const plan = endPlan(detail, { when, endsOn, ahead, reason, today })
  const { settle } = plan
  const nameOf = (id?: string) => (detail.students ?? []).find((s) => s.studentId === id)?.name ?? e('aChild')
  const names = (detail.students ?? []).filter((s) => s.name).map((s) => s.name!.split(' ')[0])
  const pick = (w: EndWhen) => { setWhen(w); setAhead(null) }

  const whens: { id: EndWhen; title: string; sub: string; off: boolean }[] = [
    { id: 'term', title: e('when.term'), sub: e('when.termSub', { date: day(detail.effectiveTo) }), off: false },
    { id: 'date', title: e('when.date'), sub: e('when.dateSub'), off: false },
    {
      id: 'mistake',
      title: e('when.mistake'),
      sub: settle.mistakeAllowed ? e('when.mistakeSub') : e('when.mistakeNo'),
      off: !settle.mistakeAllowed,
    },
  ]

  const dateError = when === 'date' && plan.blocks.includes('date')
    ? e(endsOn >= detail.effectiveTo ? 'dateAfterTerm' : 'dateBeforeStart', { start: day(detail.effectiveFrom), end: day(detail.effectiveTo) })
    : undefined

  const blockLine = plan.blocks.includes('mistake')
    ? e('block.mistake')
    : plan.open > 0
      ? e(plan.open === 1 ? 'block.settleOne' : 'block.settleMany', { count: plan.open })
      : plan.blocks.includes('date')
        ? e('block.date')
        : plan.blocks.includes('reason')
          ? e('block.reason')
          : e(plan.action === 'cancel' ? 'block.readyNow' : 'block.ready')

  const endLabel = when === 'term'
    ? e('confirm.term')
    : when === 'mistake'
      ? e('confirm.mistake')
      : e('confirm.date', { date: day(endsOn) })

  const afterLine = when === 'mistake'
    ? e('after.mistake')
    : e(when === 'term' ? 'after.term' : 'after.date', { date: day(when === 'term' ? detail.effectiveTo : endsOn), names: names.join(', ') || e('theChildren') })

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-16">
      <div role="dialog" aria-modal="true" aria-labelledby="end-agreement-title" className="w-full max-w-3xl rounded-xl bg-[rgb(var(--background-primary))] shadow-xl">
        <div className="flex items-start gap-3 border-b border-[rgb(var(--border-secondary))] p-5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[rgb(var(--state-warning-bg)/0.4)] text-[rgb(var(--state-warning-fg))]" aria-hidden="true">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <h3 id="end-agreement-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">{e('title', { title: detail.title })}</h3>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{e('sub')}</p>
          </div>
        </div>

        <div className="space-y-5 p-5">
          <section aria-labelledby="end-when">
            <h4 id="end-when" className="mb-2 text-sm font-semibold text-[rgb(var(--text-primary))]">{e('step1')}</h4>
            <div role="radiogroup" aria-labelledby="end-when" className="grid gap-2 sm:grid-cols-3">
              {whens.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  role="radio"
                  aria-checked={when === w.id}
                  aria-disabled={w.off}
                  onClick={() => { if (!w.off) pick(w.id) }}
                  className={cn(
                    'rounded-lg border p-3 text-left text-sm',
                    when === w.id ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg)/0.06)]' : 'border-[rgb(var(--border-primary))]',
                    w.off && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <b className="block text-[rgb(var(--text-primary))]">{w.title}</b>
                  <span className="text-[rgb(var(--text-secondary))]">{w.sub}</span>
                </button>
              ))}
            </div>
            {when === 'date' && (
              <div className="mt-3 max-w-xs">
                <DateInput id="end-agreement-date" label={e('lastDay')} value={endsOn} onChange={setEndsOn} calendarSystem={calendarSystem} today={today} max={detail.effectiveTo} error={dateError} />
              </div>
            )}
          </section>

          <section aria-labelledby="end-settle">
            <h4 id="end-settle" className="mb-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {e('step2')}{' '}
              <span className="font-normal text-[rgb(var(--text-tertiary))]">{plan.open > 0 ? e('leftNote', { count: plan.open }) : e('allSettled')}</span>
            </h4>
            <ul className="divide-y divide-[rgb(var(--border-secondary))] rounded-lg border border-[rgb(var(--border-secondary))]">
              {when === 'mistake' ? (
                <Item done={settle.mistakeAllowed} title={settle.mistakeAllowed ? e('items.nothingPriced') : e('items.priced')} sub={settle.mistakeAllowed ? e('items.nothingPricedSub') : e('items.pricedSub')} />
              ) : settle.owed.length === 0 ? (
                <Item done title={e('items.owedNone')} sub={e('items.owedNoneSub')} />
              ) : (
                settle.owed.map((o) => (
                  <Item
                    key={o.invoiceId}
                    done={false}
                    title={e('items.owed', { amount: money(o.amount), name: nameOf(o.studentId) })}
                    sub={`${o.invoiceNumber}${o.daysLate > 0 ? ` · ${e(o.daysLate === 1 ? 'items.lateOne' : 'items.lateMany', { count: o.daysLate })}` : ''} · ${e('items.owedSub')}`}
                  >
                    <Link to="/payments/record" search={{ invoiceId: o.invoiceId, amount: String(o.amount), studentId: o.studentId }} className={buttonVariants({ size: 'sm' })}>
                      {e('items.take', { amount: money(o.amount) })}
                    </Link>
                    <Link to="/invoices/$invoiceId" params={{ invoiceId: o.invoiceId }} className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                      {e('items.openInvoice')}
                    </Link>
                  </Item>
                ))
              )}

              {when === 'date' && (plan.aheadNeeded ? (
                <Item
                  done={!!ahead}
                  title={ahead === 'refund' ? e('items.aheadRefund', { amount: money(settle.paidAheadTotal) }) : ahead === 'keep' ? e('items.aheadKeep', { amount: money(settle.paidAheadTotal) }) : e('items.ahead', { amount: money(settle.paidAheadTotal), date: day(endsOn) })}
                  sub={ahead ? e('items.aheadDone') : settle.paidAhead.map((p) => `${nameOf(p.studentId)} ${money(p.amount)}`).join(' · ') + ` · ${e('items.aheadSub')}`}
                >
                  {ahead ? (
                    <Button size="sm" variant="outline" onClick={() => setAhead(null)}>{e('items.undo')}</Button>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => setAhead('refund')}>{e('items.refund', { amount: money(settle.paidAheadTotal) })}</Button>
                      <Button size="sm" variant="outline" onClick={() => setAhead('keep')}>{e('items.keep')}</Button>
                    </>
                  )}
                </Item>
              ) : (
                <Item done title={e('items.aheadNone')} sub={e('items.aheadNoneSub')} />
              ))}

              {settle.drafts.length === 0 ? (
                <Item done title={e('items.draftsNone')} sub={e('items.draftsNoneSub')} />
              ) : (
                <Item done={false} title={e(settle.drafts.length === 1 ? 'items.draftsOne' : 'items.draftsMany', { count: settle.drafts.length })} sub={e('items.draftsSub')}>
                  {settle.drafts.map((d) => (
                    <Link key={d.invoiceId} to="/invoices/$invoiceId" params={{ invoiceId: d.invoiceId }} className={buttonVariants({ size: 'sm', variant: 'outline' })}>
                      {d.invoiceNumber}
                    </Link>
                  ))}
                </Item>
              )}
            </ul>
          </section>

          <ul className="space-y-2 text-sm text-[rgb(var(--text-secondary))]">
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" /><span><b className="text-[rgb(var(--text-primary))]">{e('effects.keep')}</b> {e('effects.keepSub')}</span></li>
            <li className="flex gap-2"><ArrowRight className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-info-fg))]" aria-hidden="true" /><b className="text-[rgb(var(--text-primary))]">{afterLine}</b></li>
            <li className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-warning-fg))]" aria-hidden="true" /><span><b className="text-[rgb(var(--text-primary))]">{e('effects.priceOnly')}</b>{' '}<Link to="/agreements/$agreementId/change" params={{ agreementId: detail.id }} className="font-semibold underline">{e('effects.changeTerms')}</Link> {e('effects.priceOnlySub')}</span></li>
          </ul>

          <section>
            <label htmlFor="end-agreement-reason" className="mb-2 block text-sm font-semibold text-[rgb(var(--text-primary))]">
              {e('step3')} <span className="font-normal text-[rgb(var(--text-tertiary))]">{e('step3Sub')}</span>
            </label>
            <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label={e('reasons')}>
              {REASONS.map((r) => {
                const text = e(`reason.${r}`)
                return (
                  <button key={r} type="button" aria-pressed={reason === text} onClick={() => setReason(text)} className={cn('rounded-full border px-3 py-1 text-sm', reason === text ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--action-primary-bg)/0.08)] text-[rgb(var(--text-primary))]' : 'border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))]')}>
                    {text}
                  </button>
                )
              })}
            </div>
            <Textarea id="end-agreement-reason" value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder={e('reasonPlaceholder')} maxLength={500} rows={2} aria-describedby="end-agreement-reason-hint" />
            <p id="end-agreement-reason-hint" className="mt-1 text-xs text-[rgb(var(--text-tertiary))]">{e('reasonHint', { min: MIN_END_REASON })}</p>
          </section>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-secondary))] p-5">
          <span className="mr-auto text-sm text-[rgb(var(--text-tertiary))]" role="status">{blockLine}</span>
          <Button variant="outline" onClick={onClose} disabled={isPending}>{e('keepIt')}</Button>
          <Button
            variant="danger"
            disabled={isPending || plan.blocks.length > 0}
            onClick={() => onEnd({ when, endsOn: when === 'date' ? endsOn : null, ahead: plan.aheadNeeded ? ahead : null, reason: reason.trim(), plan })}
          >
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {endLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function Item({ done, title, sub, children }: { done: boolean; title: string; sub: string; children?: React.ReactNode }) {
  const { t } = useTranslation('payments')
  const state = t(done ? 'agreementEnd.items.srDone' : 'agreementEnd.items.srOpen')
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <span
        className={cn('flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold', done ? 'bg-[rgb(var(--state-success-bg)/0.4)] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg)/0.4)] text-[rgb(var(--state-warning-fg))]')}
        aria-hidden="true"
      >
        {done ? '✓' : '!'}
      </span>
      <span className="text-sm text-[rgb(var(--text-secondary))]">
        <span className="sr-only">{state} </span>
        <b className="block text-[rgb(var(--text-primary))]">{title}</b>
        {sub}
      </span>
      {children && <span className="col-span-2 flex flex-wrap justify-end gap-1.5 sm:col-span-1">{children}</span>}
    </li>
  )
}
