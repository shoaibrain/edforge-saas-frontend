/**
 * A parent's Fees (design: finance/parent/fees.html): one line for the whole
 * family, a card per child with what each bill is for and when it is due, and
 * the receipts and statements. Paying here waits for online payments, which
 * schools don't take yet; until then the card says to pay at the school office.
 */
import { createContext, useContext, useId, useLayoutEffect, useState } from 'react'
import { useFinanceFlag } from '@edforge/abac'
import { useDownloadReceiptPdf, useDownloadStatementPdf } from '@edforge/finance-services'
import { Avatar, Button, ErrorState, OfflineBanner, Row as PaperRow, Skeleton, SkeletonRow, StatusWord, cn, useIsPhone, type Face } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { formatGradeLabel } from '@edforge/types'
import { familyMoney } from '../../../hooks/familyMoney'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { useSettings } from '../../../lib/shell-context'
import { SiblingBills } from '../../parent-portal/SiblingBills'
import { PortalAccessError } from '../../portal-shared/PortalAccessError'
import { PageTitle } from '../PageTitle'
import { useMyChildren, type ChildOfMine } from '../today/useParentToday'
import { childFeesOf, familyOwedOf, type BillLine, type ChildFees, type FamilyOwed, type ReceiptRow } from './model'
import { useFamilyBills, useFamilyReceipts } from './useFamilyFees'

/** How many receipts stand on the page before All. */
const SHOWN = 3

/** A family's word for how it paid; a wallet keeps its own name. */
const PAID_BY: Partial<Record<string, string>> = { stripe: 'card', bank_transfer: 'bank', cash: 'cash', cheque: 'cheque' }

/** A receipt or statement has no page picture: its row opens the PDF. */
const NO_PICTURE: Face = { is: 'ready', pages: [] }

const CARD = 'box-border min-w-0 rounded-2xl bg-background-secondary shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none'

/** The currency the family's bills are in, for when the school's can't be read. */
const BillCurrency = createContext<string | undefined>(undefined)

function useWords() {
  const { t, i18n } = useTranslation(['portal', 'payments', 'common'])
  const language = i18n.language
  const settings = useSettings()
  const money = familyMoney(settings, useContext(BillCurrency))
  const timeZone = settings.timezone ?? undefined
  const today = schoolToday(settings.timezone)
  const day = (date: string) => formatSchoolDate(date, 'monthDay', { language })
  return {
    t,
    money,
    /** A bill's line, as drawn: the figure alone, under a total that names the currency. */
    figure: (value: number) =>
      `${value < 0 ? '−' : ''}${localDigits(money(Math.abs(value), { symbol: false }), language)}`,
    today,
    day,
    n: (value: number) => localDigits(String(value), language),
    /** The school's date of a moment. */
    dayOf: (moment: string) =>
      day(new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(moment))),
    time: (moment: number) =>
      localDigits(new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(moment)), language),
    names: (names: readonly string[]) =>
      names.length > 1 ? `${names.slice(0, -1).join(', ')}${t('familyToday.and')}${names[names.length - 1]}` : names[0] ?? '',
    classOf: (child: { gradeLevel?: string; section?: string }) => {
      if (!child.gradeLevel) return ''
      const grade = /^\d+$/.test(child.gradeLevel) ? t('familyToday.grade', { grade: localDigits(child.gradeLevel, language) }) : formatGradeLabel(child.gradeLevel)
      return child.section ? `${grade} ${child.section}` : grade
    },
  }
}

function Pair({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn('flex justify-between gap-3 border-t-[0.5px] border-separator py-2.5 text-sm leading-5', className)}>
      <dt className="text-text-secondary">{label}</dt>
      <dd className="m-0 text-right tabular-nums" data-clarity-mask="true">{value}</dd>
    </div>
  )
}

function ToPay({ owed }: { owed: FamilyOwed | null }) {
  const w = useWords()
  const { t } = w
  const payHere = useFinanceFlag('finFamilyPay')
  const card = cn(CARD, 'p-5')

  if (!owed) {
    return (
      <div className={card}>
        <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{t('familyFees.allPaid')}</p>
        <h2 className="ef-display mb-0 mt-1.5 text-phone-title3 font-[650] leading-7">{t('familyFees.nothing')}</h2>
      </div>
    )
  }
  const { child, bill } = owed.first
  const amount = w.money(owed.total)
  return (
    <div className={card}>
      <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary" data-clarity-mask="true">
        {bill.daysLate > 0
          ? t('familyFees.lateHead', { name: child.firstName, what: bill.what, count: bill.daysLate, n: w.n(bill.daysLate) })
          : t('familyFees.dueHead', { name: child.firstName, what: bill.what, day: w.day(bill.due) })}
      </p>
      <h2 className="ef-display mb-1 mt-1.5 text-phone-title3 font-[650] leading-7" data-clarity-mask="true">
        {t('familyFees.forNames', { amount, names: w.names(owed.children.map((c) => c.firstName)) })}
      </h2>
      {payHere ? (
        // The drawn payment has no page yet: it is on in the capture build alone.
        <>
          <p className="mb-4 mt-0 text-phone-subhead leading-5 text-text-secondary">{t('familyFees.payWays')}</p>
          <Button className="rounded-xl font-semibold leading-5.5 shadow-none phone:h-12 phone:w-full phone:text-base">{t('familyFees.pay', { amount })}</Button>
          <p className="mb-0 mt-2 text-center">
            <button type="button" className="border-0 bg-transparent p-0 text-sm font-medium leading-5.5 text-tint">{t('familyFees.payPart')}</button>
          </p>
        </>
      ) : (
        <p className="m-0 text-phone-subhead leading-5 text-text-secondary">{t('parent.payAtSchool', { ns: 'payments' })}</p>
      )}
    </div>
  )
}

function ChildBills({ fees }: { fees: ChildFees }) {
  const w = useWords()
  const { t } = w
  const id = useId()
  const { child, bills, total } = fees
  const what = (line: BillLine) => (line.kind === 'paid' ? t('familyFees.paidSoFar') : line.kind === 'credit' ? t('familyFees.credit') : line.what)

  return (
    <section aria-labelledby={id} className={cn(CARD, 'px-4 pb-1.5 pt-4')}>
      <div className={cn('flex items-center gap-3', bills.length ? 'mb-2' : 'mb-2.5')}>
        <Avatar name={`${child.firstName} ${child.lastName}`} personId={child.studentId} personKind="student" size="md" decorative />
        <div className="min-w-0 flex-1">
          <b id={id} className="block text-lg leading-6.5" data-clarity-mask="true">{child.firstName} {child.lastName}</b>
          <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{w.classOf(child)}</p>
        </div>
        {bills.length ? (
          <div className="ef-display text-phone-title3 font-[650] leading-8 tracking-tight tabular-nums" data-clarity-mask="true">{w.money(total)}</div>
        ) : (
          <StatusWord tone="success" label={t('familyFees.paid')} />
        )}
      </div>
      {bills.map((bill) => (
        <dl key={bill.id} className="m-0">
          {bill.lines.map((line) => <Pair key={line.key} label={what(line)} value={w.figure(line.amount)} />)}
          <Pair label={t('familyFees.due')} value={bill.daysLate > 0 ? t('familyFees.dueLate', { day: w.day(bill.due), count: bill.daysLate, n: w.n(bill.daysLate) }) : w.day(bill.due)} />
        </dl>
      ))}
    </section>
  )
}

interface ReceiptsProps {
  schoolId: string
  receipts: ReturnType<typeof useFamilyReceipts>
  children: readonly ChildOfMine[]
  /** Each child's billing account, for its statement. */
  accounts: ReadonlyMap<string, string>
  all: boolean
  onAll: () => void
}

function Receipts({ schoolId, receipts, children, accounts, all, onAll }: ReceiptsProps) {
  const w = useWords()
  const { t } = w
  const receipt = useDownloadReceiptPdf()
  const statement = useDownloadStatementPdf()
  const nameOf = (studentId: string) => children.find((c) => c.studentId === studentId)?.firstName ?? ''
  const line = (r: ReceiptRow) =>
    t('familyFees.receiptLine', {
      names: w.names(r.studentIds.map(nameOf).filter(Boolean)),
      method: PAID_BY[r.gateway] ? t(`familyFees.method.${PAID_BY[r.gateway]}`) : t(`paymentGateways.gatewayLabels.${r.gateway}`, { ns: 'payments' }),
      date: w.dayOf(r.paidAt),
    })
  const rows = all ? receipts.rows : receipts.rows.slice(0, SHOWN)

  if (!receipts.isLoading && !receipts.isError && !receipts.rows.length && !accounts.size) return null

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="ef-display m-0 text-phone-title3 font-[650] leading-7">{t('familyFees.receipts')}</h2>
        {!all && (receipts.rows.length > SHOWN || receipts.more) && (
          <Button variant="plain" size="sm" aria-label={t('familyFees.allLabel')} onClick={onAll}>{t('familyFees.all')}</Button>
        )}
      </div>
      <div className={cn(CARD, 'overflow-hidden px-4 py-1')}>
        {[...accounts].map(([studentId, accountId]) => (
          <PaperRow
            key={accountId}
            kind="statement"
            face={NO_PICTURE}
            name={t('familyFees.statement')}
            line={nameOf(studentId)}
            onOpen={() => statement.mutate({ schoolId, accountId, studentName: nameOf(studentId) })}
          />
        ))}
        {receipts.isError ? (
          <ErrorState size="inline" title={t('familyFees.receiptsFailed')} onRetry={receipts.retry} />
        ) : (
          // The rows already read stay while older ones come in.
          rows.map((r) => (
            <PaperRow
              key={r.paymentId}
              kind="receipt"
              face={NO_PICTURE}
              name={w.money(r.amount)}
              line={line(r)}
              onOpen={() => receipt.mutate({ paymentId: r.paymentId, schoolId, receiptNumber: r.receiptNumber })}
            />
          ))
        )}
        {receipts.isLoading && <SkeletonRow index={0} kind="today" lead="tile" />}
      </div>
    </section>
  )
}

function Loading() {
  const { t } = useTranslation('portal')
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{t('familyFees.loading')}</p>
      <div className={cn(CARD, 'mb-3.5 p-5')}>
        <Skeleton className="h-5.5 w-7/10" />
        <Skeleton className="mt-2.5 h-3.5 w-1/2" />
        <Skeleton className="mt-4.5 h-12 rounded-xl" />
      </div>
      <div className="overflow-hidden rounded-2xl bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

function Family({ schoolId, list }: { schoolId: string; list: ChildOfMine[] }) {
  const w = useWords()
  const { t } = w
  const phone = useIsPhone()
  const { schools, activeSchool } = useSchoolChoices()
  const ids = list.map((c) => c.studentId)
  const bills = useFamilyBills(schoolId, ids)
  const [allReceipts, setAllReceipts] = useState(false)
  const receipts = useFamilyReceipts(schoolId, bills.byChild, allReceipts)
  const asOf = bills.asOf ? w.time(bills.asOf) : undefined
  const school = schools.length < 2 ? activeSchool?.name : undefined

  const title = (
    <PageTitle
      title={t('familyFees.title')}
      line={school || asOf ? <>{school && <span className="block">{school}</span>}{asOf && <span className="block">{t('fresh.asOf', { ns: 'common', time: asOf })}</span>}</> : undefined}
    />
  )
  const offline = asOf ? <OfflineBanner className="mb-4" message={t('familyFees.offline', { time: asOf })} /> : <OfflineBanner className="mb-4" />

  let body
  if (!bills.byChild) {
    body = bills.failed ? <ErrorState size="page" title={t('familyFees.unreachable')} onRetry={bills.retry} /> : <Loading />
  } else {
    const byChild = bills.byChild
    const cards = list.map((c) => childFeesOf(c, byChild.get(c.studentId) ?? [], w.today))
    const everBilled = [...byChild.values()].some((invoices) => invoices.some((i) => i.status !== 'draft' && i.status !== 'cancelled'))
    if (!everBilled) {
      body = <p className="mt-2 text-base leading-6 text-text-secondary">{t('familyFees.noBills')}</p>
    } else {
      const owed = familyOwedOf(cards)
      const accounts = new Map(
        [...byChild].flatMap(([studentId, invoices]) => {
          const account = invoices.find((i) => i.studentAccountId)?.studentAccountId
          return account ? [[studentId, account] as const] : []
        }),
      )
      const receiptsPart = <Receipts schoolId={schoolId} receipts={receipts} accounts={accounts} all={allReceipts} onAll={() => setAllReceipts(true)}>{list}</Receipts>
      const childCards = cards.map((fees) => <ChildBills key={fees.child.studentId} fees={fees} />)
      body = (
        <BillCurrency.Provider value={[...byChild.values()].flat()[0]?.currency}>
          {bills.failed && <p role="status" className="ef-banner mb-4">{t('familyFees.stale', { time: asOf })}</p>}
          {phone ? (
            <div className="grid gap-3.5">
              <ToPay owed={owed} />
              {owed ? <>{childCards}{receiptsPart}</> : <>{receiptsPart}{childCards}</>}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 items-start gap-5">
                <ToPay owed={owed} />
                {receiptsPart}
              </div>
              <div className="mt-4 grid grid-cols-2 items-start gap-4">{childCards}</div>
            </>
          )}
        </BillCurrency.Provider>
      )
    }
  }

  return (
    <>
      <SiblingBills schoolId={schoolId} studentIds={ids} />
      {title}
      <div data-page-offline="" className="contents">{offline}</div>
      {body}
    </>
  )
}

export function FeesPage({ schoolId }: { schoolId: string }) {
  useFramePage()
  const { t } = useTranslation('portal')
  const phone = useIsPhone()
  const name = t('familyFees.title')
  // Fees is one of the dock's places: on a phone the frame's bar draws its large title.
  useLayoutEffect(() => (phone ? publishPhoneChrome({ chrome: 'root', title: name, hideTabBar: false }).release : undefined), [phone, name])
  const family = useMyChildren(schoolId)

  if (family.isLoading) return <><PageTitle title={t('familyFees.title')} /><Loading /></>
  if (family.error) return <PortalAccessError error={family.error} portal="parent" onRetry={family.refetch} />
  if (!family.children.length) return <ErrorState size="page" title={t('noChildren.title')} description={t('noChildren.body')} />
  return <Family schoolId={schoolId} list={family.children} />
}
