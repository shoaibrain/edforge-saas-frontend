/**
 * Take a payment on a phone (#717 spec §5.2, Counter.png): one screen from
 * finding the student to the receipt in their parent's hand. Same rules and
 * the same submit path as the desktop counter (useTakePayment): oldest first,
 * one request per receipt with its idempotency key kept on retry.
 */
import { useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  Avatar,
  DateInput,
  FormSection,
  GroupedList,
  Input,
  ListRow,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  SearchBar,
  SegmentedControl,
  StickySaveBar,
  Switch,
  Textarea,
} from '@edforge/ui'
import { useSearchStudents } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { OFFLINE_METHODS, calendarKind, counterLate, counterOwed, dayLabel, isWalletMethod, manualMethodLabel, manualMethodWord, type ManualMethod } from '../../../lib/finance'
import { amountInWords } from '../../../utils/amount-in-words'
import { gradeLabelOf } from '../generate-invoice/labels'
import { lateText } from '../../shared/late-tone'
import { PaymentDone, type PaidSnapshot } from './PaymentDone'
import { HeldPaymentNotice } from '../../shared/HeldPaymentNotice'
import { useTakePayment, type PaySearch } from './useTakePayment'

export function PhoneCounter({ schoolId, search }: { schoolId: string; search: PaySearch }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.phone.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const router = useRouter()
  const settings = useFinanceSettings()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => formatWhole(n)
  const calendar = calendarKind(settings.calendarSystem)
  const p = useTakePayment(schoolId, search, { phone: true })
  const [snapshot, setSnapshot] = useState<PaidSnapshot | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)

  const leave = () => (router.history.canGoBack() ? router.history.back() : void navigate({ to: '/payments' }))
  const child = p.children[0]
  const name = child?.name || p.payerAccount?.studentFullName || p.payerAccount?.studentName || (p.payer?.kind === 'student' ? p.payer.name : '')
  const several = p.children.length > 1
  // The same total as the desktop counter: a fee billed twice counts once (S1-11).
  const owedAll = counterOwed(p.lines)
  // Late by the same rule on both counters: a repeated fee counts once (S3-11).
  const { amount: lateAmount, days: lateDays } = counterLate(p.lines)
  const a = p.allocation
  const wallets = p.methods.filter(isWalletMethod)
  const wallet = isWalletMethod(p.method)
  const firstName = (studentId: string) => p.children.find((c) => c.studentId === studentId)?.name.split(' ')[0] ?? ''

  const record = async () => {
    const paid = p.lines.filter((l) => (a.paying.get(l.key) ?? 0) > 0).map((l) => ({ key: l.key, label: l.kind === 'opening' ? k('previousDues') : l.fee, amount: a.paying.get(l.key)! }))
    setSnapshot({ name, method: p.method, lines: paid, stillOwed: Math.max(0, owedAll - a.applied), paidDate: p.paidDate })
    await p.submit()
  }

  if (p.result && snapshot) {
    return (
      <PaymentDone
        schoolId={schoolId}
        result={p.result}
        snapshot={snapshot}
        money={money}
        dateLabel={(d) => dayLabel(d, calendar, lang)}
        onNext={() => {
          setSnapshot(null)
          setNoteOpen(false)
          p.reset()
        }}
        onClose={leave}
        onOpen={(paymentId) => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId }, search: {} as never })}
      />
    )
  }

  if (!p.payer) {
    return (
      <>
        <OfflineBanner />
        <MobilePageFrame title={k('title')} back={{ label: k('cancel'), onPress: leave }}>
          <HeldPaymentNotice schoolId={schoolId} students={[]} onShow={(studentId) => p.setTokens([{ kind: 'student', studentId, name: '' }])} />
          <FindStudent schoolId={schoolId} onPick={(s) => p.setTokens([{ kind: 'student', studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, studentNumber: s.studentNumber }])} />
        </MobilePageFrame>
      </>
    )
  }

  const recordLabel = p.blocked ? k('recordIdle') : k(`record_${p.method}`, { amount: money(a.applied) })
  const summary = p.amount > 0 && !a.overpaid && !p.loading ? (a.change > 0 ? k('giveBack', { amount: money(a.change) }) : k('stillOwed', { amount: money(Math.max(0, owedAll - a.applied)) })) : undefined

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        title={k('title')}
        back={{ label: k('cancel'), onPress: leave }}
        state={p.failedToLoad ? 'error' : 'ready'}
        errorTitle={t('takePayment.loadFailed')}
        bottomBar={
          <StickySaveBar
            summary={summary}
            status={p.blocked && !p.loading && p.amount > 0 ? p.blocked : undefined}
            statusTone="warning"
            primary={{ label: recordLabel, onPress: () => void record(), disabled: !!p.blocked || p.busy, busy: p.busy, busyLabel: k('recording') }}
          />
        }
      >
        <HeldPaymentNotice schoolId={schoolId} students={p.children.map((c) => c.studentId)} />

        <GroupedList aria-label={k('payer')}>
          <ListRow
            leading={<Avatar decorative name={name || '?'} src={personPicture('student', child?.studentId ?? p.payerAccount?.studentId)} size="lg" className="max-h-[48px] max-w-[48px] ring-0" />}
            title={
              // One wrapping line: at large text on a narrow phone the amount drops under the name instead of drawing over it.
              <span className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="min-w-0">
                  <b className="block font-semibold wrap-break-word">{name}</b>
                  {child?.grade && <span className="block text-sm text-[rgb(var(--text-secondary))] phone:text-phone-footnote phone:text-[rgb(var(--text-tertiary))]">{gradeLabelOf(child.grade, t)}</span>}
                </span>
                {!p.loading && (
                  <span className="ms-auto block text-end">
                    <b className="block text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{owedAll > 0 ? money(owedAll) : k('paidUp')}</b>
                    {lateAmount > 0 && <span className={`block text-sm ${lateText(lateDays)}`}>{k('late', { amount: money(lateAmount), count: lateDays })}</span>}
                  </span>
                )}
              </span>
            }
          />
          <ListRow title={k('someoneElse')} onPress={p.reset} />
        </GroupedList>

        {p.paidTodayOnAccount && (
          <p role="note" className="m-0 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm leading-snug text-[rgb(var(--state-warning-fg))]">
            {k('paidToday', { name })}
          </p>
        )}

        {several && (
          <GroupedList header={k('payingFor')}>
            {p.children.map((c) => (
              <ListRow
                key={c.studentId}
                title={c.name}
                subtitle={k('childOwes', { amount: money(p.lines.filter((l) => l.studentId === c.studentId).reduce((n, l) => n + l.owed, 0)) })}
                control={<Switch checked={!p.left.has(c.studentId)} onChange={() => p.toggleChild(c.studentId)} aria-label={k('include', { name: c.name })} />}
              />
            ))}
          </GroupedList>
        )}

        <MobileCardList
          header={k('covers')}
          items={p.lines}
          getKey={(l) => l.key}
          state={p.loading ? 'loading' : p.lines.length === 0 ? 'empty' : 'ready'}
          empty={{ title: k('nothingOwed'), body: k('nothingOwedBody') }}
          renderRow={(l) => {
            const on = p.included.has(l.key)
            const paying = a.paying.get(l.key) ?? 0
            const meta = l.duplicate
              ? k('billedTwice')
              : on && paying > 0 && paying < l.owed
                ? k('paysPart', { amount: money(paying) })
                : l.daysLate > 0
                  ? <span className={lateText(l.daysLate)}>{k('daysLate', { count: l.daysLate })}</span>
                  : l.dueDate
                    ? k('due', { date: dayLabel(l.dueDate, calendar, lang) })
                    : undefined
            const title = l.kind === 'opening' ? k('previousDues') : l.fee
            return (
              <MobileCardRow
                selectable
                selected={on}
                onSelectedChange={(next) => p.setIncluded(new Set(next ? [...p.included, l.key] : [...p.included].filter((x) => x !== l.key)))}
                selectLabel={k('tick', { item: title })}
                title={several ? `${firstName(l.studentId)} · ${title}` : title}
                meta={meta}
                trailing={<span className={on ? undefined : 'font-normal text-[rgb(var(--text-secondary))]'}>{money(l.owed)}</span>}
              />
            )
          }}
        />

        <FormSection title={k('payment')} error={p.error ?? undefined}>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="phone-counter-amount" className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('takePayment.money.amount')}</label>
            <Input
              id="phone-counter-amount"
              inputMode="decimal"
              onFocus={(e) => e.currentTarget.select()}
              enterKeyHint="done"
              value={p.received}
              onChange={(e) => p.setReceived(e.target.value)}
              placeholder="0"
              prefix={<span className="text-sm font-semibold">{settings.currency}</span>}
              className="text-2xl font-bold tabular-nums"
            />
            {a.overpaid ? (
              <p role="status" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{t('takePayment.money.overpaid', { method: manualMethodWord(t, p.method), amount: money(a.toCollect) })}</p>
            ) : a.applied > 0 ? (
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('words', { words: amountInWords(a.applied, lang), count: a.paying.size })}</p>
            ) : null}
          </div>

          {p.presets.length > 0 && (
            <div role="group" aria-label={t('takePayment.money.presets')} className="flex flex-wrap gap-2">
              {p.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    if (preset.studentId) p.setIncluded(new Set(p.lines.filter((l) => l.studentId === preset.studentId && p.included.has(l.key)).map((l) => l.key)))
                    p.setAmount(preset.amount)
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-primary))] px-3.5 text-sm text-[rgb(var(--text-secondary))]"
                >
                  {preset.studentId ? t('takePayment.money.preset.child', { name: firstName(preset.studentId) }) : t(`takePayment.money.preset.${preset.id}`)}
                  <b className="tabular-nums text-[rgb(var(--text-primary))]">{money(preset.amount)}</b>
                </button>
              ))}
            </div>
          )}

          <SegmentedControl
            aria-label={k('method')}
            value={p.method}
            onChange={(m) => p.setMethod(m as ManualMethod)}
            tabs={OFFLINE_METHODS.map((m) => ({ id: m, label: manualMethodLabel(t, m) }))}
            className="w-full"
          />

          {wallets.length > 0 && (
            <div role="radiogroup" aria-label={t('takePayment.money.wallets')} className="flex flex-wrap gap-2">
              {wallets.map((m: ManualMethod) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={p.method === m}
                  onClick={() => p.setMethod(m)}
                  className={
                    p.method === m
                      ? 'inline-flex min-h-11 items-center rounded-full border border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft)/0.6)] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))]'
                      : 'inline-flex min-h-11 items-center rounded-full border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-primary))] px-3.5 text-sm text-[rgb(var(--text-secondary))]'
                  }
                >
                  {manualMethodLabel(t, m)}
                </button>
              ))}
            </div>
          )}

          {p.method !== 'cash' && (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t(wallet ? 'takePayment.money.walletReference' : p.method === 'cheque' ? 'takePayment.money.chequeNumber' : 'takePayment.money.bankReference')}
              <Input value={p.reference} maxLength={100} onChange={(e) => p.setReference(e.target.value)} aria-describedby={wallet ? 'phone-counter-wallet-hint' : undefined} />
              {wallet && <span id="phone-counter-wallet-hint" className="text-xs font-normal text-[rgb(var(--text-tertiary))]">{t('takePayment.money.walletHint')}</span>}
            </label>
          )}

          <DateInput label={t('takePayment.money.receivedOn')} value={p.paidDate} onChange={p.setPaidDate} max={p.today} today={p.today} calendarSystem={settings.calendarSystem} />

          {noteOpen ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">
              {k('note')}
              <Textarea value={p.notes} maxLength={500} rows={2} onChange={(e) => p.setNotes(e.target.value)} />
            </label>
          ) : (
            <button type="button" onClick={() => setNoteOpen(true)} className="min-h-11 self-start text-base font-medium text-[rgb(var(--tint))]">
              {t('takePayment.money.note')}
            </button>
          )}
        </FormSection>
      </MobilePageFrame>
    </>
  )
}

function FindStudent({ schoolId, onPick }: { schoolId: string; onPick: (s: { studentId: string; fullName: string; currentGradeLevel: string; studentNumber?: string }) => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.phone.${key}`, o)
  const [query, setQuery] = useState('')
  const results = useSearchStudents(schoolId, query)
  const items = results.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <SearchBar value={query} onChange={setQuery} placeholder={k('search')} autoFocus />
      {query.length < 2 ? (
        <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{k('searchHint')}</p>
      ) : (
        <MobileCardList
          aria-label={k('results')}
          items={items}
          getKey={(s) => s.studentId}
          state={results.isLoading ? 'loading' : results.isError ? 'error' : items.length === 0 ? 'empty' : 'ready'}
          empty={{ title: k('noMatch', { query }) }}
          errorTitle={k('searchFailed')}
          onRetry={() => void results.refetch()}
          renderRow={(s) => (
            <MobileCardRow
              leading={<Avatar decorative name={s.fullName} src={personPicture('student', s.studentId)} size="md" className="ring-0" />}
              title={s.fullName}
              meta={[s.currentGradeLevel ? gradeLabelOf(s.currentGradeLevel, t) : '', s.studentNumber ? k('number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ')}
              onPress={() => onPick(s)}
            />
          )}
        />
      )}
    </div>
  )
}
