/**
 * Bills and payment for the chosen student. Wide screens show the two as
 * steps with the receipt beside them; a phone shows them in one column with
 * Take in the foot.
 */
import { Fragment, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, Banknote, Check, RefreshCw } from 'lucide-react'
import { Avatar, SegmentedControl, Skeleton, useIsPhone, OfflineBanner } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { DiscountEditor } from '../../components/billing/take-payment/DiscountEditor'
import { discountTotal } from '../../components/billing/take-payment/counter-discount'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { useCurrentAcademicYear, useStudentAccounts } from '@edforge/finance-services'
import { referenceRequired } from '../../lib/finance'
import { useAppStore } from '../../stores/app.store'
import type { Counter } from './useCounter'
import { gradeAndSection, momentOf } from './model'
import { useClockTime, useCounterWords } from './words'
import { CounterReceipt } from './CounterReceipt'
import { TakeCard } from './Take'
import { Group, ReadFailed } from './parts'
import { PaidOn } from './PaidOn'

/** The drawn wait: who is paying, then the rows that will be their bills. */
function PayStepSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-busy="true" className="ct">
      <div className="mb-4.5 flex items-center gap-3.5">
        <Skeleton className="size-14 flex-none" />
        <div className="min-w-0 flex-1">
          <Skeleton className="h-4.5 w-3/5" />
          <Skeleton className="mt-2 h-3 w-2/5" />
        </div>
      </div>
      <div aria-hidden="true" className="h-10 w-1/2 rounded-lg bg-[rgb(var(--background-tertiary))]" />
      <ul className="ct-group m-0 mt-4 list-none p-0">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="ct-row bg-[rgb(var(--background-secondary))]">
            <span className="ct-main">
              <Skeleton className="my-1 h-3.5 w-[52%]" />
              <Skeleton className="h-[11px] w-[34%]" />
            </span>
            <Skeleton className="h-3.5 w-18 flex-none" />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PayStep({ c, commits }: { c: Counter; commits: boolean }) {
  const { k, money, figure, symbol, day } = useCounterWords()
  const { t } = useTranslation('payments')
  const phone = useIsPhone()
  const navigate = useNavigate()
  const clock = useClockTime()
  const name = c.student?.fullName ?? c.lines.find((l) => !l.sibling)?.studentName ?? ''
  const contact = c.family?.primaryContact.name
  const first = name.split(' ')[0] ?? name
  const grade = (c.student as { currentGradeLevel?: string } | undefined)?.currentGradeLevel
  const studentId = c.student?.studentId
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const year = useCurrentAcademicYear(studentId ? schoolId : '')
  const filters = { studentId, include: 'payerContact', classSectionYear: year.data?.yearId } as const
  const account = useStudentAccounts(studentId && !year.isLoading ? schoolId : '', filters).data[0]
  const guardian = account?.payerContact
  const [discounting, setDiscounting] = useState<string | null>(null)

  if (c.loading) return <PayStepSkeleton rows={phone ? 4 : 7} />
  if (c.failedToLoad) return <ReadFailed message={k('billsFailed')} onRetry={c.reread} />

  const own = c.lines.filter((l) => !l.sibling)
  const siblings = c.lines.filter((l) => l.sibling)
  const held = c.state === 'unsure' || c.state === 'checking'
  const { sums } = c
  const gradeOfSibling = (id: string) => c.siblings.find((s) => s.studentId === id)?.gradeLevel

  const bill = (l: (typeof c.lines)[number]) => {
    const invoiceId = c.canDiscount && c.ticked.has(l.key) && l.items?.length ? l.invoiceId : undefined
    const off = l.discount ?? (invoiceId ? discountTotal(c.discounts.get(invoiceId)) : 0)
    const title = l.kind === 'opening' ? k('opening') : l.title
    const siblingGrade = l.sibling ? gradeOfSibling(l.studentId) : undefined
    return (
      <Fragment key={l.key}>
        <label className="ct-bill" data-task-line="">
          {/* The kit's box (.f-chk), a button as the tables' selection boxes are. */}
          <button
            type="button"
            role="checkbox"
            aria-checked={c.ticked.has(l.key)}
            aria-label={l.sibling ? k('addSibling', { name: l.studentName.split(' ')[0], fee: title }) : title}
            onClick={() => c.toggle(l.key)}
            disabled={held}
            className="ct-chk"
          >
            {c.ticked.has(l.key) ? <Check aria-hidden="true" /> : null}
          </button>
          {l.sibling ? <Avatar name={l.studentName} src={personPicture('student', l.studentId)} size="sm" decorative /> : null}
          <span className="ct-main" data-clarity-mask="true">
            <span className="ct-title">
              {l.sibling ? [l.studentName, siblingGrade ? gradeLabelOf(siblingGrade, t) : null].filter(Boolean).join(' · ') : title}
            </span>
            <span className="ct-sub">
              {l.sibling ? `${title} · ` : l.invoiceNumber ? `${l.invoiceNumber} · ` : ''}
              {l.daysLate > 0 ? (
                <span className={l.daysLate > 30 ? 'ct-late-danger' : 'ct-late-warning'}>{k('daysLate', { count: l.daysLate })}</span>
              ) : l.dueDate ? (
                k('due', { date: day(l.dueDate) })
              ) : (
                k('broughtForward')
              )}
              {l.duplicate ? ` · ${k('billedTwice')}` : ''}
            </span>
          </span>
          <span className="ct-val flex flex-col items-end" data-clarity-mask="true">
            {figure(l.owed)}
            {invoiceId ? (
              <button
                type="button"
                onClick={() => setDiscounting(discounting === l.key ? null : l.key)}
                aria-expanded={discounting === l.key}
                disabled={held}
                className="ef-press ct-link"
              >
                {off > 0 ? k('discounted', { amount: money(off) }) : k('discount')}
              </button>
            ) : null}
          </span>
        </label>
        {invoiceId && discounting === l.key && !held ? (
          <DiscountEditor line={l} value={c.discounts.get(invoiceId)} onChange={(d) => c.setDiscount(invoiceId, d)} onDone={() => setDiscounting(null)} money={money} />
        ) : null}
      </Fragment>
    )
  }

  // What someone typed stays as typed; an untouched field shows what is ticked.
  const untouched = sums.received ? figure(sums.received) : ''
  const giveBackHere = phone && c.method === 'cash' && sums.giveBack > 0 ? ` ${k('giveBackSentence', { amount: money(sums.giveBack) })}` : ''
  const amountHint = c.amountIsUnreadable
    ? k('unreadable')
    : sums.received <= 0
      ? k('tickOrType')
      : sums.left > 0
        ? `${k('stillOwed', { amount: money(sums.left) })}${giveBackHere}`
        : sums.extra > 0
          ? c.extraChoices.length > 0
            ? k('overBills', { amount: money(sums.extra) })
            : k('nothingOver', { amount: money(sums.extra), total: money(sums.received - sums.extra) })
          : `${k('clears')}${giveBackHere}`

  const moneyField = (id: string, label: string, value: string, onChange: (v: string) => void, extra?: { invalid?: boolean; describedBy?: string }) => (
    <>
      <span id={`${id}-label`} className="ct-fld-label">
        {label}
      </span>
      <label className="ct-inp">
        <span aria-hidden="true">{symbol}</span>
        <input
          // allow-native-form-control: the counter's drawn money field, with the currency inside it
          id={id}
          inputMode="decimal"
          disabled={held}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-labelledby={`${id}-label`}
          aria-describedby={extra?.describedBy}
          aria-invalid={extra?.invalid || undefined}
        />
      </label>
    </>
  )

  const amount = (
    <div className="ct-fld ct-amt">
      {moneyField('counter-amount', k('amountReceived'), c.amountText ?? untouched, c.setAmountText, {
        invalid: c.amountIsUnreadable,
        describedBy: 'counter-amount-hint',
      })}
      <p id="counter-amount-hint" className="ct-hint">
        {amountHint}
      </p>
    </div>
  )

  // Cash handed over is asked on a wide screen; a phone says what to give back under the amount.
  const second =
    c.method === 'cash' ? (
      phone ? null : sums.extra > 0 ? (
        <div className="ct-fld ct-amt">
          {c.placed === 'change' ? (
            <>
              <span className="ct-fld-label">{k('changeDue')}</span>
              <p className="ct-chg">
                <Banknote aria-hidden="true" />
                <span>
                  {k('giveBackWord')} <b>{money(sums.extra)}</b>
                </span>
              </p>
            </>
          ) : null}
        </div>
      ) : (
        <div className="ct-fld ct-amt">
          {moneyField('counter-given', k('cashGiven'), c.givenText ?? untouched, c.setGivenText, { describedBy: 'counter-given-hint' })}
          {sums.giveBack > 0 ? (
            <p id="counter-given-hint" className="ct-chg">
              <Banknote aria-hidden="true" />
              <span>
                {k('giveBackWord')} <b>{money(sums.giveBack)}</b>
              </span>
            </p>
          ) : (
            <p id="counter-given-hint" className="ct-hint">
              {sums.cashShort > 0 ? k('short', { amount: money(sums.cashShort) }) : k('exact')}
            </p>
          )}
        </div>
      )
    ) : (
      <div className="ct-fld">
        <span id="counter-reference-label" className="ct-fld-label">
          {k(`reference.${c.method}`, { defaultValue: k('reference.other') })}
        </span>
        <label className="ct-inp">
          <input
            // allow-native-form-control: the counter's drawn field
            id="counter-reference"
            disabled={held}
            value={c.reference}
            placeholder={k('referencePlaceholder')}
            onChange={(e) => c.setReference(e.target.value)}
            aria-labelledby="counter-reference-label"
            aria-required={referenceRequired(c.method) || undefined}
          />
        </label>
        <p className="ct-hint">{k('referenceHint')}</p>
      </div>
    )

  const choice =
    sums.extra > 0 && c.extraChoices.includes('change') ? (
      <div className="ct-span" role="radiogroup" aria-label={k('whereExtra', { amount: money(sums.extra) })}>
        <button
          type="button"
          role="radio"
          aria-checked={c.placed === 'change'}
          onClick={() => c.setPlaced(c.placed === 'change' ? null : 'change')}
          disabled={held}
          className="ef-press ct-opt"
        >
          <span aria-hidden="true" className="ct-radio" />
          <span>
            {k('giveExtraBack', { amount: money(sums.extra) })}
            <small>{k('receiptIsFor', { amount: money(sums.received - sums.extra) })}</small>
          </span>
        </button>
      </div>
    ) : null

  const recentMinutes = c.recent ? Math.max(1, Math.round((Date.now() - Date.parse(momentOf(c.recent))) / 60000)) : 0
  const warnings = (
    <>
      {c.recent && (
        <div role="alert" className="ct-warn ct-span">
          <AlertTriangle aria-hidden="true" />
          <div>
            <b>{k('paidMinutes', { count: recentMinutes })}</b>
            {k('takeOnlyIfSecond', { amount: money(c.recent.amount), time: clock(momentOf(c.recent)), receipt: c.recent.receiptNumber ?? '' })}{' '}
            <button type="button" onClick={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: c.recent!.id } })} className="ef-press ct-link">
              {k('openPayment')}
            </button>
          </div>
        </div>
      )}
      {c.refusal && (
        <p role="alert" className="ct-span m-0 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {c.refusal}
        </p>
      )}
      {c.notRecorded && (
        <p role="status" className="ct-span m-0 flex items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm">
          <RefreshCw aria-hidden="true" className="h-4 w-4 flex-none" />
          {k('notRecorded')}
        </p>
      )}
      {c.partRecorded > 0 && (
        <p role="status" className="ct-span m-0 flex items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm">
          <RefreshCw aria-hidden="true" className="h-4 w-4 flex-none" />
          {k('partRecorded', { amount: money(c.partRecorded) })}
        </p>
      )}
    </>
  )

  const paidBy = (
    <div className="ct-fld ct-span">
      <span className="ct-fld-label">{k('paidBy')}</span>
      {c.methods.length <= 4 ? (
        <SegmentedControl
          className="ct-seg"
          aria-label={k('paidBy')}
          value={c.method}
          onChange={(v) => c.setMethod(v as Counter['method'])}
          tabs={c.methods.map((m) => ({ id: m, label: <MethodName method={m} />, disabled: held }))}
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
              <MethodName method={m} />
            </button>
          ))}
        </div>
      )}
    </div>
  )

  const who = (
    <>
      {year.isError && <ReadFailed message={k('sectionsFailed')} onRetry={year.refetch} />}
      <div className="ct-who">
      {phone ? null : (
        <span aria-hidden="true" className="ct-n ct-done-n">
          <Check />
        </span>
      )}
      <Avatar name={name} src={personPicture('student', c.student?.studentId)} size="lg" className={phone ? 'size-14' : 'size-11'} decorative />
      <div className="ct-who-text" data-clarity-mask="true">
        <b data-testid="counter-payer">{name}</b>
        <span>{[gradeAndSection(grade ? gradeLabelOf(grade, t) : undefined, account), guardian ? [guardian.name, guardian.relationship].filter(Boolean).join(', ') : contact].filter(Boolean).join(' · ')}</span>
      </div>
      <button type="button" onClick={() => c.pick(null)} disabled={held} className="ef-press ct-link ml-auto">
        {k('change')}
      </button>
      </div>
    </>
  )

  const familyPays = contact ? <span>{k('paysForBoth', { name: contact })}</span> : null
  const nothingOwed = c.lines.length === 0 ? <p className="text-phone-subhead text-[rgb(var(--text-secondary))]">{k('nothingOwed', { name: first })}</p> : null
  const offline = (
    <OfflineBanner
      className="ct-offline"
      message={
        <>
          <b>{k('noInternet')}</b> {k('offlineWhy')}
        </>
      }
    />
  )
  const ticks = own.filter((l) => c.ticked.has(l.key)).length

  if (phone) {
    return (
      <div className={held ? 'ct ct-column ct-held' : 'ct ct-column'}>
        {offline}
        {who}
        {nothingOwed ?? (
          <>
            <div className="ct-owe">
              <span>{k('owesTitle')}</span>
              <span>{k('oldestFirst')}</span>
            </div>
            <Group>{own.map(bill)}</Group>
            {siblings.length > 0 && (
              <>
                <div className="ct-owe ct-owe-family">
                  <span>{k('alsoFamily')}</span>
                  {familyPays}
                </div>
                <Group>{siblings.map(bill)}</Group>
              </>
            )}
            {paidBy}
            {amount}
            {choice}
            {second}
            <div className="space-y-3">{warnings}</div>
            <PaidOn c={c} />
          </>
        )}
      </div>
    )
  }

  return (
    <div className={held ? 'ct ct-held' : 'ct'}>
      {offline}
      <div className="ct-wide">
        <div>
          <section className="ct-step ct-who-step" aria-label={k('whoStep')}>
            {who}
          </section>
          {nothingOwed ?? (
            <>
              <section className="ct-step" aria-labelledby="counter-bills">
                <StepHead id="counter-bills" n={2} done={ticks > 0} title={k('bills')} value={k('ticked', { on: ticks, count: own.length })} />
                {own.map(bill)}
                {siblings.length > 0 && (
                  <>
                    <div className="ct-fam">
                      <span>{k('alsoFamily')}</span>
                      {familyPays}
                    </div>
                    {siblings.map(bill)}
                  </>
                )}
              </section>
              <section className="ct-step" aria-labelledby="counter-payment">
                <StepHead id="counter-payment" n={3} title={k('payment')} value={money(sums.taken)} />
                <div className="ct-pay">
                  {paidBy}
                  {amount}
                  {second}
                  {choice}
                  {warnings}
                  <div className="ct-span">
                    <PaidOn c={c} />
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
        <div className="ct-side">
          <p className="ct-label mb-2">{k('theReceipt')}</p>
          <CounterReceipt c={c} studentName={name} />
          {/* A tablet in the hand says an unknown answer in the foot, beside its button. */}
          {held && !commits ? null : <TakeCard c={c} studentName={name} commits={commits} />}
        </div>
      </div>
    </div>
  )
}

function StepHead({ id, n, done, title, value }: { id: string; n: number; done?: boolean; title: ReactNode; value: ReactNode }) {
  return (
    <div className="ct-sh">
      <span aria-hidden="true" className={done ? 'ct-n ct-done-n' : 'ct-n'}>
        {done ? <Check /> : n}
      </span>
      <h3 id={id}>{title}</h3>
      <span className="ct-sh-value">{value}</span>
    </div>
  )
}

/** The segment's short word: "Bank" for a bank transfer. */
function MethodName({ method }: { method: Counter['method'] }) {
  const words = useCounterWords()
  return <>{method === 'bank_transfer' ? words.k('methodBank') : words.method(method)}</>
}
