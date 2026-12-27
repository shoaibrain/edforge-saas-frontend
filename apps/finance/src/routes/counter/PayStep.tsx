/**
 * Bills and payment for the chosen student. Wide screens show the two as
 * steps with the receipt beside them; a phone shows them in one column with
 * Take in the foot.
 */
import { Fragment, useState } from 'react'
import { Banknote, AlertTriangle, RefreshCw } from 'lucide-react'
import {
  Avatar,
  Checkbox,
  Input,
  SegmentedControl,
  Skeleton,
  TaskLayout,
  TaskLine,
  TaskStep,
  TaskStepSkeleton,
  useIsPhone,
  OfflineBanner,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { DiscountEditor } from '../../components/billing/take-payment/DiscountEditor'
import { discountTotal } from '../../components/billing/take-payment/counter-discount'
import { referenceRequired } from '../../lib/finance'
import { useTranslation } from '@edforge/i18n'
import type { Counter } from './useCounter'
import { momentOf } from './model'
import { useCounterWords } from './words'
import { CounterReceipt } from './CounterReceipt'
import { TakeCard } from './Take'
import { useReadTime } from './words'
import { ReadFailed } from './parts'
import { PaidOn } from './PaidOn'

export function PayStep({ c }: { c: Counter }) {
  const { k, money, day, method } = useCounterWords()
  const { t } = useTranslation('payments')
  const phone = useIsPhone()
  const readTime = useReadTime()
  const name = c.student?.fullName ?? c.lines.find((l) => !l.sibling)?.studentName ?? ''
  const contact = c.family?.primaryContact.name
  const first = name.split(' ')[0] ?? name
  const [discounting, setDiscounting] = useState<string | null>(null)

  if (c.loading) {
    return (
      <TaskLayout side={phone ? undefined : <Skeleton className="h-100 w-full" />}>
        <TaskStepSkeleton />
        <TaskStepSkeleton />
      </TaskLayout>
    )
  }
  if (c.failedToLoad) return <ReadFailed message={k('billsFailed')} onRetry={c.reread} />

  const own = c.lines.filter((l) => !l.sibling)
  const siblings = c.lines.filter((l) => l.sibling)
  const held = c.state === 'unsure' || c.state === 'checking'
  const { sums } = c

  const bill = (l: (typeof c.lines)[number], lead?: React.ReactNode) => {
    const invoiceId = c.canDiscount && c.ticked.has(l.key) && l.items?.length ? l.invoiceId : undefined
    const off = l.discount ?? (invoiceId ? discountTotal(c.discounts.get(invoiceId)) : 0)
    return (
    <Fragment key={l.key}>
    <TaskLine
      lead={
        <>
          <Checkbox
            checked={c.ticked.has(l.key)}
            onChange={() => c.toggle(l.key)}
            aria-label={l.kind === 'opening' ? k('opening') : l.title}
            disabled={held}
          />
          {lead}
        </>
      }
      // With large text the amount moves under the bill instead of over it.
      className="flex-wrap leading-snug [&>span.min-w-0]:basis-32 [&>span.min-w-0]:break-words [&>span.whitespace-nowrap]:ml-auto"
      title={l.sibling ? `${l.studentName} · ${l.title}` : l.kind === 'opening' ? k('opening') : l.title}
      detail={
        <>
          {l.invoiceNumber ? `${l.invoiceNumber} · ` : ''}
          {l.daysLate > 0 ? (
            <span className={l.daysLate > 30 ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-warning-fg))]'}>
              {k('daysLate', { count: l.daysLate })}
            </span>
          ) : l.dueDate ? (
            k('due', { date: day(l.dueDate) })
          ) : (
            k('broughtForward')
          )}
          {l.duplicate ? ` · ${k('billedTwice')}` : ''}
        </>
      }
      trailing={
        <span className="flex flex-col items-end">
          {money(l.owed)}
          {invoiceId ? (
            <button
              type="button"
              onClick={() => setDiscounting(discounting === l.key ? null : l.key)}
              aria-expanded={discounting === l.key}
              disabled={held}
              className="ef-press min-h-8 text-phone-footnote font-semibold text-[rgb(var(--tint))] disabled:opacity-45"
            >
              {off > 0 ? k('discounted', { amount: money(off) }) : k('discount')}
            </button>
          ) : null}
        </span>
      }
    />
    {invoiceId && discounting === l.key && !held ? (
      <DiscountEditor line={l} value={c.discounts.get(invoiceId)} onChange={(d) => c.setDiscount(invoiceId, d)} onDone={() => setDiscounting(null)} money={money} />
    ) : null}
    </Fragment>
    )
  }

  const amount = (
    <div>
      <label htmlFor="counter-amount" className="mb-1 block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
        {k('amountReceived')}
      </label>
      <Input
        id="counter-amount"
        inputMode="decimal"
        disabled={held}
        value={c.amountText ?? String(sums.received || '')}
        onChange={(e) => c.setAmountText(e.target.value)}
        aria-describedby="counter-amount-hint"
        aria-invalid={c.amountIsUnreadable || undefined}
      />
      <p id="counter-amount-hint" className="mt-1 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
        {c.amountIsUnreadable
          ? k('unreadable')
          : sums.received <= 0
            ? k('tickOrType')
            : sums.left > 0
              ? k('stillOwed', { amount: money(sums.left) })
              : sums.extra > 0
                ? k('overBills', { amount: money(sums.extra) })
                : k('clears')}
      </p>
    </div>
  )

  const second =
    c.method === 'cash' ? (
      sums.extra > 0 ? null : (
        <div>
          <label htmlFor="counter-given" className="mb-1 block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {k('cashGiven')}
          </label>
          <Input
            id="counter-given"
            inputMode="decimal"
            disabled={held}
            value={c.givenText ?? String(sums.received || '')}
            onChange={(e) => c.setGivenText(e.target.value)}
            aria-describedby="counter-given-hint"
          />
          {sums.giveBack > 0 ? (
            <p id="counter-given-hint" className="mt-2 mb-0 flex items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-success-bg))] px-3 py-2 text-sm font-semibold text-[rgb(var(--state-success-fg))]">
              <Banknote aria-hidden="true" className="h-4 w-4" />
              {k('giveBack', { amount: money(sums.giveBack) })}
            </p>
          ) : (
            <p id="counter-given-hint" className="mt-1 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
              {sums.cashShort > 0 ? k('short', { amount: money(sums.cashShort) }) : k('exact')}
            </p>
          )}
        </div>
      )
    ) : (
      <div>
        <label htmlFor="counter-reference" className="mb-1 block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
          {k(`reference.${c.method}`, { defaultValue: k('reference.other') })}
        </label>
        <Input
          id="counter-reference"
          disabled={held}
          value={c.reference}
          placeholder={k('referencePlaceholder')}
          onChange={(e) => c.setReference(e.target.value)}
          aria-required={referenceRequired(c.method) || undefined}
        />
        <p className="mt-1 mb-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{k('referenceHint')}</p>
      </div>
    )

  const choice =
    sums.extra > 0 && c.extraChoices.includes('change') ? (
      <label className="flex cursor-pointer items-start gap-3 border-t border-[rgb(var(--separator))] py-2.5">
        <Checkbox
          checked={c.placed === 'change'}
          onChange={() => c.setPlaced(c.placed === 'change' ? null : 'change')}
          disabled={held}
          aria-label={k('giveExtraBack', { amount: money(sums.extra) })}
        />
        <span className="text-phone-subhead">
          {k('giveExtraBack', { amount: money(sums.extra) })}
          <small className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{k('receiptIsFor', { amount: money(sums.taken - (c.placed === 'change' ? 0 : sums.extra)) })}</small>
        </span>
      </label>
    ) : sums.extra > 0 ? (
      <p className="m-0 text-phone-footnote text-[rgb(var(--state-warning-fg))]">{k('nothingOver', { amount: money(sums.extra) })}</p>
    ) : null

  const notices = (
    <>
      {c.recent && (
        <div role="alert" className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--state-warning-fg))]" />
          <span>
            <b className="block">{k('paidMinutes', { count: Math.max(1, Math.round((Date.now() - Date.parse(momentOf(c.recent))) / 60000)) })}</b>
            {k('takeOnlyIfSecond', { amount: money(c.recent.amount), receipt: c.recent.receiptNumber ?? '' })}
          </span>
        </div>
      )}
      {c.refusal && (
        <p role="alert" className="m-0 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {c.refusal}
        </p>
      )}
      {c.notRecorded && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm">
          <RefreshCw aria-hidden="true" className="h-4 w-4 flex-none" />
          {k('notRecorded')}
        </p>
      )}
      {c.partRecorded > 0 && (
        <p role="status" className="m-0 flex items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm">
          <RefreshCw aria-hidden="true" className="h-4 w-4 flex-none" />
          {k('partRecorded', { amount: money(c.partRecorded) })}
        </p>
      )}
    </>
  )

  const paidBy = (
    <div>
      <span className="mb-1 block text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('paidBy')}</span>
      {c.methods.length <= 4 ? (
        <SegmentedControl
          aria-label={k('paidBy')}
          value={c.method}
          onChange={(v) => c.setMethod(v as Counter['method'])}
          tabs={c.methods.map((m) => ({ id: m, label: method(m), disabled: held }))}
        />
      ) : (
        // Wallet schools have seven ways to pay: they wrap, where one row would run off a phone.
        <div role="group" aria-label={k('paidBy')} className="flex flex-wrap gap-2">
          {c.methods.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={c.method === m}
              onClick={() => c.setMethod(m)}
              disabled={held}
              className="ef-press inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 text-sm font-semibold aria-pressed:bg-[rgb(var(--tint))] aria-pressed:text-[rgb(var(--on-tint))] disabled:opacity-45"
            >
              {method(m)}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  const family = siblings.length > 0 && (
    <>
      <p className="m-0 mt-1.5 flex justify-between gap-3 border-t border-[rgb(var(--separator))] pt-3 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
        <span>{k('alsoFamily')}</span>
        {contact ? <span>{k('paysForBoth', { name: contact })}</span> : null}
      </p>
      {siblings.map((l) =>
        bill(l, <Avatar name={l.studentName} src={personPicture('student', l.studentId)} size="sm" decorative />),
      )}
    </>
  )

  const who = (
    <div className="flex flex-wrap items-center gap-3.5">
      <Avatar name={name} src={personPicture('student', c.student?.studentId)} size="lg" decorative />
      <div className="min-w-min grow basis-0" data-clarity-mask="true">
        <b data-testid="counter-payer" className="block text-lg leading-6.5 font-semibold">{name}</b>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">
          {[(c.student as { currentGradeLevel?: string } | undefined)?.currentGradeLevel, contact ? t('takePayment.payer.contact', { name: contact }) : null, c.contactPhone].filter(Boolean).join(' · ')}
        </span>
      </div>
      <button type="button" onClick={() => c.pick(null)} disabled={held} className="ef-press ml-auto min-h-10 text-sm font-semibold text-[rgb(var(--tint))] disabled:opacity-45">
        {k('change')}
      </button>
    </div>
  )

  const nothingOwed = c.lines.length === 0 ? <p className="text-phone-subhead text-[rgb(var(--text-secondary))]">{k('nothingOwed', { name: first })}</p> : null
  const offline = <OfflineBanner since={c.readAt ? readTime(c.readAt) : undefined} />
  const ticks = own.filter((l) => c.ticked.has(l.key)).length

  if (phone) {
    return (
      <div className="space-y-3.5">
        {offline}
        {who}
        {nothingOwed ?? (
          <>
            <p className="mx-1 mb-0 flex justify-between text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
              <span>{k('owesTitle')}</span>
              <span>{k('oldestFirst')}</span>
            </p>
            <div className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4">
              {own.map((l, i) => (
                <div key={l.key} className={i === 0 ? '[&>[data-task-line]]:border-t-0' : ''}>{bill(l)}</div>
              ))}
              {family}
            </div>
            {paidBy}
            {amount}
            {second}
            {choice}
            <PaidOn c={c} />
            {notices}
          </>
        )}
      </div>
    )
  }

  return (
    <>
      {offline}
      <TaskLayout
        side={
          <div>
            <p className="m-0 mb-2 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{k('theReceipt')}</p>
            <CounterReceipt c={c} studentName={name} />
            <TakeCard c={c} studentName={name} />
          </div>
        }
      >
        <div className="mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-5 py-3">{who}</div>
        {nothingOwed ?? (
          <>
            <TaskStep id="counter-bills" n={2} done={ticks > 0} title={k('bills')} value={k('ticked', { on: ticks, count: own.length })}>
              {own.map((l) => bill(l))}
              {family}
            </TaskStep>
            <TaskStep id="counter-payment" n={3} title={k('payment')} value={money(sums.taken)}>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                <div className="col-span-2">{paidBy}</div>
                {amount}
                {second}
                <div className="col-span-2 space-y-3">
                  {choice}
                  <PaidOn c={c} />
                  {notices}
                </div>
              </div>
            </TaskStep>
          </>
        )}
      </TaskLayout>
    </>
  )
}
