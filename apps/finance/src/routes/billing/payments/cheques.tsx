/**
 * Cheques waiting to clear
 *
 * Route: /finance/payments/cheques (router-local `/payments/cheques`), pushed
 * from Payments. Behind the finCheques flag (#1505).
 *
 * The accounts already count a cheque as paid when it is taken; this page is
 * where the accountant records the bank's answer. Mark cleared is quiet: the
 * row leaves and a toast offers Undo, and the clearance is sent only when the
 * toast's time is up (the API never reopens a settled cheque, so Undo is a
 * hold on this device, see useChequeDesk). Mark bounced opens the sheet that
 * asks what the bank said and states what the reversal changes.
 *
 * Who acts: the school's accountant and the tenant admin. A principal, a vice
 * principal and anyone else with Finance read the same page without buttons.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useFinanceFlag, useIsSchoolAccountant, useIsTenantAdmin } from '@edforge/abac'
import { useChequePayments, useSetChequeClearance } from '@edforge/finance-services'
import { EmptyState, ErrorState, FreshLine, MobilePageFrame, OfflineBanner, PageHero, Button, Skeleton, useOnlineStatus } from '@edforge/ui'
import { formatCurrency } from '@aibrains/shared-types/utils/currency'
import { hasFraction, normalizeCurrencyLocale } from '@edforge/types/use-currency'
import { Info } from 'lucide-react'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { chequeClearanceRefusal } from '../../../lib/finance-error-messages'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { BIG_AT, settledThisWeek, totalOf, waitingCheques, type WaitingCheque } from '../../../components/billing/cheques/cheque-view'
import { firstName, type ChequeFormat } from '../../../components/billing/cheques/cheque-format'
import { ChequeSlip } from '../../../components/billing/cheques/ChequeSlip'
import { ChequeRow, type ChequeActions } from '../../../components/billing/cheques/ChequeRow'
import { BigChequeList } from '../../../components/billing/cheques/BigChequeList'
import { SettledList } from '../../../components/billing/cheques/SettledList'
import { BounceSheet } from '../../../components/billing/cheques/BounceSheet'
import { UNDO_MS, useChequeDesk } from '../../../components/billing/cheques/useChequeDesk'

export default function ChequesPage() {
  const { t, i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const flagOn = useFinanceFlag('finCheques')
  const isAccountant = useIsSchoolAccountant(schoolId)
  const isAdmin = useIsTenantAdmin()
  const canAct = isAccountant || isAdmin
  const online = useOnlineStatus()
  const settings = useFinanceSettings()
  const schoolCurrency = useSchoolCurrency()
  const timeZone = useSchoolTimeZone()
  const today = useSchoolToday()
  const { num } = useLocalNumbers()
  const query = useChequePayments(schoolId, { enabled: flagOn })
  const desk = useChequeDesk(schoolId)
  const bounce = useSetChequeClearance(schoolId)
  const [bouncing, setBouncing] = useState<WaitingCheque | null>(null)
  const [bounceError, setBounceError] = useState<string | undefined>()

  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const payments = query.data ?? []
  const currency = schoolCurrency ?? payments.find((p) => p.currency)?.currency
  const fmt: ChequeFormat = useMemo(() => {
    const locale = normalizeCurrencyLocale(i18n.language)
    const kind = calendarKind(settings.calendarSystem)
    return {
      money: (amount) => (currency ? formatCurrency(amount, currency, { decimals: hasFraction(amount) ? 2 : 0, locale }) : num(amount)),
      day: (iso) => dayLabel(iso, kind, lang),
      grade: (grade) => (grade ? gradeLabelOf(grade, t) : ''),
      num,
      numberFormat: settings.numberFormat === 'south_asian' ? 'south_asian' : 'international',
      currency,
    }
  }, [currency, i18n.language, lang, num, settings.calendarSystem, settings.numberFormat, t])

  const waiting = useMemo(() => waitingCheques(payments, today, timeZone).filter((c) => !desk.hidden.has(c.payment.id)), [payments, today, timeZone, desk.hidden])
  const settled = useMemo(() => settledThisWeek(payments, today, timeZone), [payments, today, timeZone])

  const back = { label: t('chequesPage.back'), href: '/finance/payments', onPress: () => void navigate({ to: '/payments' }) }

  const actions: ChequeActions = {
    canAct,
    online,
    onClear: (c) => {
      const p = c.payment
      const student = firstName(p, p.receiptNumber ?? '')
      const amount = fmt.money(p.amount)
      const undo = desk.clear(p.id, [p.studentName, p.receiptNumber].filter(Boolean).join(' · '))
      toast.success(online ? t('chequesPage.cleared', { student, amount }) : t('chequesPage.clearedOffline', { student }), {
        duration: UNDO_MS,
        action: { label: t('chequesPage.undo'), onClick: undo },
      })
    },
    onBounce: (c) => {
      setBounceError(undefined)
      setBouncing(c)
    },
    refusal: (c) => {
      const save = desk.parked.get(c.payment.id)
      if (!save) return undefined
      return chequeClearanceRefusal({ response: { status: save.reason?.status, data: { code: save.reason?.code } } }, t)
    },
  }

  const confirmBounce = (reason: string) => {
    const c = bouncing
    if (!c) return
    const p = c.payment
    setBounceError(undefined)
    bounce.mutate(
      { paymentId: p.id, data: { outcome: 'bounced', reason } },
      {
        onSuccess: () => {
          setBouncing(null)
          const studentId = p.studentId
          toast(t('chequesPage.bounced', { receipt: p.receiptNumber ?? '', student: firstName(p, ''), amount: fmt.money(p.amount) }), {
            action: studentId ? { label: t('chequesPage.openAccount'), onClick: () => void navigate({ to: '/accounts/$studentId', params: { studentId } }) } : undefined,
          })
        },
        onError: (err) => setBounceError(chequeClearanceRefusal(err, t)),
      },
    )
  }

  const title = t('chequesPage.title')
  const header = <PageHero variant="detail" back={back} title={title} />

  let body: ReactNode
  if (!flagOn) {
    body = <EmptyState size="page" title={t('financeErrors.chequeClearance.off')} action={<Button variant="secondary" onClick={back.onPress}>{back.label}</Button>} />
  } else if (query.isPending) {
    body = (
      <div role="status" aria-label={t('chequesPage.loading')} className="flex flex-col gap-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-8 phone:grid-cols-1 phone:gap-3.5">
            <Skeleton className="aspect-[2.35/1] w-full rounded-[10px] phone:aspect-auto phone:h-38" />
            <div className="flex flex-col gap-3">
              <Skeleton className="h-10 w-48" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
        ))}
      </div>
    )
  } else if (query.isError && payments.length === 0) {
    body = <ErrorState size="page" title={t('chequesPage.error')} onRetry={() => void query.refetch()} />
  } else {
    const total = totalOf(waiting)
    const late = waiting.filter((c) => c.late).length
    const big = waiting.length >= BIG_AT
    const lastCleared = settled.find((s) => s.outcome === 'cleared')
    body = (
      <>
        {!online && <OfflineBanner className="mb-4" message={t('chequesPage.offline')} />}
        {waiting.length === 0 ? (
          <div className="mb-6 flex flex-col items-center gap-2 rounded-2xl bg-background-secondary px-5 pb-8 pt-7 text-center">
            <ChequeSlip ghost className="mb-3 w-full max-w-110" />
            <h2 className="m-0 text-lg font-semibold leading-7 text-primary">{t('chequesPage.empty.title')}</h2>
            <p className="m-0 max-w-115 text-sm leading-5 text-secondary">
              {t('chequesPage.empty.body')}
              {lastCleared && <> {t('chequesPage.empty.last', { date: fmt.day(lastCleared.settled) })}</>}
            </p>
            {canAct && (
              <Button variant="secondary" className="mt-2" onClick={() => void navigate({ to: '/payments/record' })}>
                {t('chequesPage.empty.take')}
              </Button>
            )}
          </div>
        ) : (
          <>
            <h2 className="mb-1.5 max-w-[40ch] text-2xl font-semibold leading-8 text-primary" data-clarity-mask="true">
              {t('chequesPage.lead', { count: waiting.length, num: num(waiting.length), amount: fmt.money(total) })}
            </h2>
            <p className="mb-1 max-w-[62ch] text-base leading-6 text-secondary">
              {big ? (late > 0 ? t('chequesPage.bigSum', { count: late, num: num(late) }) : t('chequesPage.bigSumNone')) : t('chequesPage.sum')}
            </p>
            <FreshLine className="mb-5 block" asOf={query.dataUpdatedAt} timeZone={timeZone} />
            {!canAct && (
              <p className="mb-4 flex items-center gap-2 text-sm leading-5 text-secondary">
                <Info aria-hidden="true" className="h-4 w-4 flex-none" />
                {t('chequesPage.readOnly')}
              </p>
            )}
            {big ? (
              <BigChequeList cheques={waiting} fmt={fmt} actions={actions} />
            ) : (
              <ul className="m-0 mb-5 flex list-none flex-col p-0">
                {waiting.map((c, i) => (
                  <ChequeRow key={c.payment.id} cheque={c} primary={i === 0} fmt={fmt} actions={actions} />
                ))}
              </ul>
            )}
          </>
        )}
        <SettledList settled={settled} fmt={fmt} />
      </>
    )
  }

  return (
    <MobilePageFrame chrome="pushed" title={title} back={back} desktopHeader={header}>
      <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-2 md:px-6">{body}</div>
      {bouncing && (
        <BounceSheet
          key={bouncing.payment.id}
          cheque={bouncing}
          fmt={fmt}
          sending={bounce.isPending}
          error={bounceError}
          onCancel={() => setBouncing(null)}
          onConfirm={confirmBounce}
        />
      )}
    </MobilePageFrame>
  )
}
