/**
 * A student's account (review screen "A student's account", design-review
 * src/finance/s/accounts__statement.js): everything between the school and one
 * family, with the balance after every line. The statement starts from what
 * was brought forward and ends on the figure at the top; beside it the open
 * bills split what is late from what is not due yet. On wide screens the
 * right column holds what waits for approval, the open bills, the family and
 * the year's totals. Take payment is the one filled action. A phone reads the
 * same statement, one column, Remind and Take in the dock.
 *
 * Left out, with the gap they wait on:
 * - "since 2079" under the name: the account read has no enrolment date.
 * - The guardian's relation ("mother") and a sibling's ("Sister"): the family
 *   read carries the payer's name and phone only.
 * - The payment plan card: no instalment-plan read for one student.
 * - "Propose a credit note" for the accountant, and the credit note waiting
 *   card: the API has no credit-note proposal (see CreditNoteSheet).
 */
import { carryName } from '@edforge/config/carried-name'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, CalendarClock, ChevronDown, ChevronLeft, Link2, Pencil, Phone, ReceiptText, RefreshCw, Send, Share, Wallet, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useFinanceFlag, useIsConcessionApprover, usePermission } from '@edforge/abac'
import { Avatar, Button, GroupedList, ListRow, MobilePageFrame, Skeleton, StickySaveBar, cn, useOnlineStatus, usePageActions } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import {
  StatementTooLongError,
  useAcademicYears,
  useAccountStatement,
  useCreateCollectionNote,
  useFamilySummary,
  usePayerPayments,
  useStudentFamily,
  useStudentInvoiceHistory,
} from '@edforge/finance-services'
import type { Invoice, Payment, StudentAccount } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings, useSchoolCurrency } from '../../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { calendarKind, dayLabel } from '../../../../lib/finance'
import { useShareStatement } from '../../../../lib/share-statement'
import { ActionsMenu, type ActionsMenuItem } from '../../../shared'
import { RecordHero } from '../../records'
import { RemindDialog } from '../../follow-up/RemindDialog'
import { gradeLabelOf } from '../../generate-invoice/labels'
import { openInvoicesOf, owedItems, previousBalanceOf, type OwedItem } from '../account-figures'
import { PreviousDuesDialog } from '../PreviousDuesDialog'
import { ALL_FROM } from '../statement-periods'
import { CreditNoteSheet } from './CreditNoteSheet'
import { WaitingApprovals } from './WaitingApprovals'
import { dayMonth, owedSplit, statementRows, yearTotals, type StatementRow } from './statement-model'

const JOB =
  'relative inline-flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] pl-3 pr-3.5 text-sm font-medium text-[rgb(var(--text-primary))] transition-colors hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:opacity-50 touch:h-11 touch:px-4 touch:text-[15px]'
const GH = 'm-0 mb-2 mt-[22px] text-lg font-semibold leading-[26px] text-[rgb(var(--text-primary))]'
const SUB = 'text-[13px] leading-[18px] text-[rgb(var(--text-secondary))]'

export interface AccountStatementProps {
  schoolId: string
  studentId: string
  account: StudentAccount
  phone: boolean
}

export function AccountStatement({ schoolId, studentId, account, phone }: AccountStatementProps) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountStatement.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const calendar = calendarKind(settings.calendarSystem)
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  // Paisa only where there are any.
  const money = (n: number) => format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 })
  // Figures in the statement, the bills and the totals go without the currency, as on the paper statement.
  const num = (n: number) => money(n).replace(/^\D*?\s*(?=[-−]?[\d\u0966-\u096F])/u, '')
  const today = useSchoolToday()
  const online = useOnlineStatus()
  const approver = useIsConcessionApprover(schoolId)
  const canCollect = usePermission('create', 'billing', schoolId)
  const canManage = usePermission('manage', 'billing', schoolId)
  const followUpOn = useFinanceFlag('finS6Contracts')
  const { label: yearLabel } = useYearLabel()

  const name = account.studentFullName ?? account.studentName
  const balance = account.balance

  const history = useStudentInvoiceHistory(schoolId, studentId)
  const invoices: Invoice[] = history.data ?? []
  const items = history.isSuccess ? owedItems(openInvoicesOf(invoices, schoolId), previousBalanceOf(account), new Date(`${today}T00:00:00`)) : []
  const split = owedSplit(items)

  const years = (useAcademicYears(schoolId).data ?? []).filter((y) => y.startDate && y.startDate.slice(0, 10) <= today).sort((a, b) => b.startDate.localeCompare(a.startDate))
  const [pickedYear, setPickedYear] = useState<string | null>(null)
  const year = years.find((y) => y.yearId === pickedYear) ?? years.find((y) => y.isCurrent) ?? years[0]
  const priorYear = year ? years[years.indexOf(year) + 1] : undefined
  const period = year ? { from: year.startDate.slice(0, 10), to: year.endDate && year.endDate.slice(0, 10) < today ? year.endDate.slice(0, 10) : today } : { from: ALL_FROM, to: today }
  const statement = useAccountStatement(schoolId, account.id, period)
  const rows = statement.data ? statementRows(statement.data.lines) : []
  const totals = yearTotals(rows)
  const payments = usePayerPayments(schoolId, { studentId }, { limit: 50 }).data ?? []

  const family = useStudentFamily(schoolId, studentId).data
  const summary = useFamilySummary(schoolId, family?.family?.id).data ?? null

  const [crediting, setCrediting] = useState(false)
  const [reminding, setReminding] = useState(false)
  const [settingDues, setSettingDues] = useState(false)
  const notes = useCreateCollectionNote(schoolId)
  const share = useShareStatement()

  const take = () => void navigate({ to: '/payments/record', search: { studentId } as never, state: carryName(name) as never })
  const showTake = canCollect && balance > 0
  const takeLabel = k('take', { amount: money(balance) })
  const inBar = usePageActions(phone || !showTake ? null : [{ label: takeLabel, icon: Wallet, kind: 'filled', onPress: take }])

  const day = (iso: string) => dayLabel(iso, calendar, lang)
  const contact = family?.family?.primaryContact
  // Remind drafts a message and records that it went (collection notes, behind the contracts flag).
  const canRemind = followUpOn && canCollect && balance > 0
  const doShare = () =>
    share.mutate(
      { schoolId, accountId: account.id, from: period.from, to: period.to, studentName: name, title: k('shareTitle', { name }) },
      {
        onSuccess: (outcome) => outcome === 'downloaded' && toast.success(k('downloaded')),
        onError: (err) => err instanceof StatementTooLongError && toast.error(k('tooLong')),
      },
    )
  const copyLink = () => {
    const copied = navigator.clipboard?.writeText(window.location.href)
    if (!copied) return void toast.error(t('studentAccount.page.copyFailed'))
    copied.then(
      () => toast.success(t('studentAccount.page.linkCopied')),
      () => toast.error(t('studentAccount.page.copyFailed')),
    )
  }
  const menu: ActionsMenuItem[] = [
    ...(canManage ? [{ label: t('accountPage.dues.menu'), icon: <Pencil className="h-4 w-4" />, onClick: () => setSettingDues(true) }] : []),
    { label: t('studentAccount.page.copyLink'), icon: <Link2 className="h-4 w-4" />, onClick: copyLink },
  ]

  const refOf = (row: StatementRow): { code: string; to: 'invoice' | 'payment'; id: string } | null => {
    if (!row.link) return null
    if (row.link.to === 'invoice') {
      const inv = invoices.find((i) => i.id === row.link!.id || i.invoiceNumber === row.link!.id)
      return inv ? { code: inv.invoiceNumber, to: 'invoice', id: inv.id } : null
    }
    const pay = payments.find((p: Payment) => p.id === row.link!.id || p.receiptNumber === row.link!.id)
    return pay?.receiptNumber ? { code: pay.receiptNumber, to: 'payment', id: pay.id } : null
  }

  const who = (
    <div className="mb-[18px] mt-2 flex min-w-0 items-center gap-3.5" data-title>
      <Avatar decorative name={name} size="xl" src={personPicture('student', studentId)} />
      <div className="min-w-0">
        <h1 className="m-0 text-2xl font-semibold leading-[30px] text-[rgb(var(--text-primary))]" data-clarity-mask="true">
          {name}
        </h1>
        {account.gradeLevel && <p className={cn('m-0', SUB)}>{gradeLabelOf(account.gradeLevel, t)}</p>}
      </div>
    </div>
  )

  const hero = (
    <section aria-label={balance < 0 ? k('inCredit') : k('owes')}>
      <p className={cn('m-0', SUB)}>{balance < 0 ? k('inCredit') : k('owes')}</p>
      <RecordHero money={money(Math.abs(balance))} />
      {balance > 0 && history.isSuccess && (split.late > 0 || split.notDue > 0) && (
        <p className="m-0 mb-0.5 mt-1 text-sm text-[rgb(var(--text-secondary))]">
          {split.late > 0 && (
            <b className="font-semibold text-[rgb(var(--state-danger-fg))]">
              {split.lateDays > 0 ? k('lateFor', { amount: money(split.late), count: split.lateDays }) : k('late', { amount: money(split.late) })}
            </b>
          )}
          {split.late > 0 && split.notDue > 0 && ' · '}
          {split.notDue > 0 && (split.nextDue ? k('dueOn', { amount: money(split.notDue), date: dayMonth(split.nextDue, calendar, lang) }) : k('notDue', { amount: money(split.notDue) }))}
        </p>
      )}
    </section>
  )

  const jobs = (
    <div className="mt-3.5 flex flex-wrap gap-2 print:hidden">
      {!phone && canRemind && (
        <button type="button" className={JOB} onClick={() => setReminding(true)} disabled={!online}>
          <Send className="h-5 w-5" aria-hidden="true" />
          {k('remind')}
        </button>
      )}
      {canManage && (
        <Link to="/agreements/create" className={JOB}>
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
          {k('paymentPlan')}
        </Link>
      )}
      {/* An accountant would "Propose a credit note" here: the API has no credit-note proposal yet (shared-types 0.127.0). */}
      {approver && items.some((i) => i.kind === 'invoice') && (
        <button type="button" className={JOB} onClick={() => setCrediting(true)} disabled={!online}>
          <ReceiptText className="h-5 w-5" aria-hidden="true" />
          {k('creditNote')}
        </button>
      )}
      <button type="button" className={JOB} onClick={doShare} disabled={share.isPending || !online}>
        <Share className="h-5 w-5" aria-hidden="true" />
        {k('share')}
      </button>
    </div>
  )

  const statementHead = (
    <div className="mb-2 mt-[22px] flex items-center justify-between gap-3">
      <h2 className="m-0 text-lg font-semibold leading-[26px] text-[rgb(var(--text-primary))]">{k('statement')}</h2>
      {years.length > 0 && year && (
        <label className="relative inline-flex">
          <span className="sr-only">{k('year')}</span>
          <select
            value={year.yearId}
            onChange={(e) => setPickedYear(e.target.value)}
            className="h-[30px] appearance-none rounded-full border-0 bg-[rgb(var(--background-secondary))] pl-3 pr-8 text-[13px] font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
          >
            {years.map((y) => (
              <option key={y.yearId} value={y.yearId}>
                {yearLabel(y)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--text-secondary))]" aria-hidden="true" />
        </label>
      )}
    </div>
  )

  const broughtForward = priorYear ? k('broughtForwardFrom', { year: yearLabel(priorYear) }) : k('broughtForward')
  const codeLink = (ref: NonNullable<ReturnType<typeof refOf>>) =>
    ref.to === 'invoice' ? (
      <Link to="/invoices/$invoiceId" params={{ invoiceId: ref.id }} className="font-mono text-[13px] text-[rgb(var(--tint-ink))] hover:underline">
        {ref.code}
      </Link>
    ) : (
      <Link to="/payments/$paymentId/receipt" params={{ paymentId: ref.id }} className="font-mono text-[13px] text-[rgb(var(--tint-ink))] hover:underline">
        {ref.code}
      </Link>
    )

  const ledger = statement.isLoading ? (
    <div aria-busy="true" className="flex flex-col gap-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-12 w-full rounded-lg" />
      ))}
    </div>
  ) : statement.isError || !statement.data ? (
    <InlineError title={k('statementFailed')} body={k('statementFailedBody')} retry={k('retry')} onRetry={() => void statement.refetch()} />
  ) : phone ? (
    <GroupedList aria-label={k('statement')}>
      {[...rows].reverse().map((r) => {
        const ref = refOf(r)
        return (
          <ListRow
            key={r.key}
            title={<span className="text-[15px]">{r.what}</span>}
            subtitle={[dayMonth(r.date, calendar, lang), ref?.code].filter(Boolean).join(' · ')}
            value={
              <span className="block text-right">
                <span className={cn('block tabular-nums', r.paid ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-primary))]')}>{r.paid ? `−${num(r.paid)}` : `+${num(r.charged)}`}</span>
                <small className={cn('block', SUB)}>{k('balanceAfter', { amount: r.balance < 0 ? `−${num(-r.balance)}` : num(r.balance) })}</small>
              </span>
            }
            href={ref ? (ref.to === 'invoice' ? `/finance/invoices/${ref.id}` : `/finance/payments/${ref.id}/receipt`) : undefined}
            onPress={ref ? () => void navigate(ref.to === 'invoice' ? { to: '/invoices/$invoiceId', params: { invoiceId: ref.id } } : { to: '/payments/$paymentId/receipt', params: { paymentId: ref.id } }) : undefined}
            accessory="none"
          />
        )
      })}
      <ListRow title={<span className="text-[15px]">{broughtForward}</span>} subtitle={dayMonth(statement.data.periodFrom, calendar, lang)} value={<span className="tabular-nums">{num(statement.data.previousBalance)}</span>} />
    </GroupedList>
  ) : (
    <div className="overflow-x-auto rounded-xl bg-[rgb(var(--background-secondary))]">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="text-left text-[13px] font-semibold text-[rgb(var(--text-secondary))]">
            <th className="whitespace-nowrap border-b border-[rgb(var(--separator))] px-3 py-2.5 font-semibold">{k('col.date')}</th>
            <th className="whitespace-nowrap border-b border-[rgb(var(--separator))] px-3 py-2.5 font-semibold">{k('col.what')}</th>
            <th className="whitespace-nowrap border-b border-[rgb(var(--separator))] px-3 py-2.5 text-right font-semibold">{k('col.charged')}</th>
            <th className="whitespace-nowrap border-b border-[rgb(var(--separator))] px-3 py-2.5 text-right font-semibold">{k('col.paid')}</th>
            <th className="whitespace-nowrap border-b border-[rgb(var(--separator))] px-3 py-2.5 text-right font-semibold">{k('col.balance')}</th>
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-[rgb(var(--separator))] [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_tr:last-child_td]:border-b-0">
          <tr className="text-[rgb(var(--text-secondary))]">
            <td className="whitespace-nowrap">
              <DayCell iso={statement.data.periodFrom} calendar={calendar} lang={lang} />
            </td>
            <td>{broughtForward}</td>
            <td />
            <td />
            <td className="text-right">
              <b className="text-[rgb(var(--text-primary))]">{num(statement.data.previousBalance)}</b>
            </td>
          </tr>
          {rows.map((r) => {
            const ref = refOf(r)
            return (
              <tr key={r.key} className="text-[rgb(var(--text-primary))]">
                <td className="whitespace-nowrap">
                  <DayCell iso={r.date} calendar={calendar} lang={lang} />
                </td>
                <td>
                  {r.what}
                  {ref && <small className="block">{codeLink(ref)}</small>}
                </td>
                <td className="whitespace-nowrap text-right">{r.charged ? num(r.charged) : ''}</td>
                <td className={cn('whitespace-nowrap text-right', r.credit && 'text-[rgb(var(--state-success-fg))]')}>{r.paid ? num(r.paid) : ''}</td>
                <td className="whitespace-nowrap text-right">
                  <b>{r.balance < 0 ? `−${num(-r.balance)}` : num(r.balance)}</b>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  // A bill is named by its fees, as the family reads it; its period when it lists none.
  const billTitle = (i: OwedItem) => {
    const inv = invoices.find((x) => x.id === i.invoiceId)
    const fees = (inv?.lineItems ?? []).map((l) => l.description).filter(Boolean)
    return fees.length > 0 ? fees.join(', ') : i.label || i.invoiceNumber || ''
  }
  const openBills = (
    <OpenBills items={items} loading={history.isLoading} failed={history.isError} onRetry={() => void history.refetch()} money={num} calendar={calendar} lang={lang} k={k} navigate={navigate} titleOf={billTitle} />
  )

  const siblings = (summary?.members ?? []).filter((m) => m.studentId !== studentId)
  const familyRows = (contact?.name || siblings.length > 0) && (
    <div>
      <h2 className={GH}>{k('family')}</h2>
      <GroupedList aria-label={k('family')}>
        {contact?.name && (
          <ListRow
            leading={
              <span className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]" aria-hidden="true">
                <Phone className="h-4 w-4" />
              </span>
            }
            title={contact.name}
            subtitle={contact.phone || undefined}
            href={contact.phone ? `tel:${contact.phone.replace(/\s+/g, '')}` : undefined}
            accessory={contact.phone ? 'chevron' : 'none'}
          />
        )}
        {siblings.map((m) => {
          const sib = family?.siblings.find((s) => s.studentId === m.studentId)
          return (
            <ListRow
              key={m.studentId}
              leading={<Avatar decorative name={m.studentName} size="md" src={personPicture('student', m.studentId)} />}
              title={m.studentName}
              subtitle={[sib?.gradeLevel ? gradeLabelOf(sib.gradeLevel, t) : null, m.balance > 0 ? k('siblingOwes', { amount: money(m.balance) }) : k('paidUp')].filter(Boolean).join(' · ')}
              href={`/finance/accounts/${m.studentId}`}
              onPress={() => void navigate({ to: '/accounts/$studentId', params: { studentId: m.studentId } })}
            />
          )
        })}
      </GroupedList>
    </div>
  )

  const totalsBlock = statement.data && (
    <div>
      <h2 className={GH}>{year ? k('soFar', { year: yearLabel(year) }) : k('soFarAll')}</h2>
      <dl className="m-0 grid grid-cols-3 gap-2 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3.5">
        {[
          [k('billed'), totals.billed],
          [k('paid'), totals.paid],
          totals.credited > 0 ? [k('credited'), totals.credited] : [balance < 0 ? k('inCredit') : k('owes'), Math.abs(balance)],
        ].map(([label, value]) => (
          <div key={label as string}>
            <dt className={SUB}>{label}</dt>
            <dd className="m-0 text-[17px] font-semibold leading-6 tabular-nums text-[rgb(var(--text-primary))]">{num(value as number)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )

  const offline = !online && (
    <p role="status" className="m-0 mb-3.5 flex items-center gap-2.5 rounded-xl bg-[rgb(var(--background-secondary))] px-3.5 py-2.5 text-sm text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]">
      <WifiOff className="h-5 w-5" aria-hidden="true" />
      <span>
        <b className="font-semibold text-[rgb(var(--text-primary))]">{k('offlineLead')}</b> {k('offline')}
      </span>
    </p>
  )

  const waiting = <WaitingApprovals schoolId={schoolId} studentId={studentId} money={money} day={day} />

  const overlays = (
    <>
      {crediting && (
        <CreditNoteSheet
          schoolId={schoolId}
          studentId={studentId}
          studentName={name}
          balance={balance}
          bills={items.flatMap((i) => (i.kind === 'invoice' && i.invoiceId ? [{ invoiceId: i.invoiceId, invoiceNumber: i.invoiceNumber ?? '', label: i.label, amountDue: i.amountDue }] : []))}
          currency={currency}
          today={today}
          money={money}
          onDone={(message) => {
            toast.success(message)
            setCrediting(false)
          }}
          onClose={() => setCrediting(false)}
        />
      )}
      {reminding && (
        <RemindDialog
          studentName={name}
          family={summary?.familyName ?? contact?.name ?? name}
          amount={money(balance)}
          oldestDue={items.find((i) => i.state === 'late')?.dueDate ? day(items.find((i) => i.state === 'late')!.dueDate!) : undefined}
          phone={contact?.phone}
          onSent={async (text) => {
            await notes.mutateAsync({ kind: 'notice', studentId, channel: 'whatsapp', text })
          }}
          onClose={() => setReminding(false)}
        />
      )}
      {settingDues && <PreviousDuesDialog account={account} schoolId={schoolId} today={today} calendarSystem={settings.calendarSystem} money={money} onClose={() => setSettingDues(false)} />}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame
        title={name}
        titleDisplay="content"
        back={{ label: k('back'), onPress: () => void navigate({ to: '/accounts' }) }}
        trailing={<ActionsMenu items={menu} label={t('studentAccount.page.moreActions')} />}
        bottomBar={
          showTake ? (
            <StickySaveBar secondary={canRemind ? { label: k('remind'), onPress: () => setReminding(true) } : undefined} primary={{ label: takeLabel, onPress: take }} />
          ) : undefined
        }
      >
        {who}
        {hero}
        {offline}
        {waiting}
        {jobs}
        {openBills}
        {familyRows}
        {statementHead}
        {ledger}
        {overlays}
      </MobilePageFrame>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-6 pb-10 pt-4">
      <Link to="/accounts" className="mb-1 mt-2 inline-flex items-center gap-0.5 text-sm text-[rgb(var(--tint-ink))] hover:underline print:hidden">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {k('backDesktop')}
      </Link>
      <div className="flex items-start gap-3">
        {who}
        <span className="flex-1" />
        <div className="mt-[18px] flex items-center gap-2 print:hidden">
          {showTake && !inBar && (
            <Button onClick={take}>
              <Wallet className="h-4 w-4" aria-hidden="true" />
              {takeLabel}
            </Button>
          )}
          <ActionsMenu items={menu} label={t('studentAccount.page.moreActions')} />
        </div>
      </div>
      {offline}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          {hero}
          {jobs}
          {statementHead}
          {ledger}
        </div>
        <div className="flex min-w-0 flex-col gap-5 [&>*>h2:first-child]:mt-0">
          {waiting}
          {openBills}
          {familyRows}
          {totalsBlock}
        </div>
      </div>
      {overlays}
    </div>
  )
}

function DayCell({ iso, calendar, lang }: { iso: string; calendar: 'bs' | 'ad'; lang: 'en' | 'ne' }) {
  return (
    <>
      {dayMonth(iso, calendar, lang)}
      {calendar === 'bs' && <small className={cn('block', SUB)}>{dayMonth(iso, 'ad', lang)}</small>}
    </>
  )
}

function InlineError({ title, body, retry, onRetry }: { title: string; body: string; retry: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-3.5 flex items-start gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] py-3 pl-3.5 pr-3 text-[rgb(var(--text-primary))]">
      <AlertTriangle className="mt-px h-5 w-5 text-[rgb(var(--state-danger-fg))]" aria-hidden="true" />
      <div className="flex-1">
        <b className="block font-semibold">{title}</b>
        <p className="m-0 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{body}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={onRetry}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        {retry}
      </Button>
    </div>
  )
}

function OpenBills({
  items,
  loading,
  failed,
  onRetry,
  money,
  calendar,
  lang,
  k,
  navigate,
  titleOf,
}: {
  titleOf: (i: OwedItem) => string
  items: readonly OwedItem[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  money: (n: number) => string
  calendar: 'bs' | 'ad'
  lang: 'en' | 'ne'
  k: (key: string, o?: Record<string, unknown>) => string
  navigate: ReturnType<typeof useNavigate>
}): ReactNode {
  if (!loading && !failed && items.length === 0) return null
  return (
    <div>
      <h2 className={GH}>{k('openBills')}</h2>
      {loading ? (
        <Skeleton className="h-28 w-full rounded-xl" />
      ) : failed ? (
        <InlineError title={k('billsFailed')} body={k('billsFailedBody')} retry={k('retry')} onRetry={onRetry} />
      ) : (
        <GroupedList aria-label={k('openBills')}>
          {items.map((i) => (
            <ListRow
              key={i.key}
              title={i.kind === 'previous' ? k('previousDues') : titleOf(i)}
              subtitle={i.kind === 'previous' ? undefined : [i.invoiceNumber, i.dueDate ? k('due', { date: dayMonth(i.dueDate, calendar, lang) }) : null].filter(Boolean).join(' · ')}
              value={
                <span className="block text-right">
                  <span className="block tabular-nums text-[rgb(var(--text-primary))]">{money(i.amountDue)}</span>
                  <small className={cn('block', i.state === 'late' ? 'font-semibold text-[rgb(var(--state-danger-fg))]' : SUB)}>
                    {i.state === 'late' ? k('daysLate', { count: i.daysLate }) : i.kind === 'previous' ? '' : k('notDueYet')}
                  </small>
                </span>
              }
              href={i.invoiceId ? `/finance/invoices/${i.invoiceId}` : undefined}
              onPress={i.invoiceId ? () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: i.invoiceId! } }) : undefined}
              accessory="none"
            />
          ))}
        </GroupedList>
      )}
    </div>
  )
}

