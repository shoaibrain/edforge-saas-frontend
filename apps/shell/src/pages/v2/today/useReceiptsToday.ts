/** Today's payments and which of their receipts were never sent: the accountant's Today and Search read the same ones. */
import { useQuery } from '@tanstack/react-query'
import { getSchoolPayments, useFinanceSwitches, usePaperDelivery } from '@edforge/finance-services'
import { takenToday, unsentOf } from './model/accountant-today'

/** One page is a busy morning; past it, the ways paid aren't counted. */
export const PAYMENTS_PAGE = 100

/** A stamp's date at the school. */
export function dayIn(timeZone: string | undefined) {
  const day = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })
  return (iso: string) => day.format(new Date(iso))
}

export function useReceiptsToday(schoolId: string, today: string, dayOf: (iso: string) => string, canRead: boolean) {
  const payments = useQuery({
    queryKey: ['today', 'payments-today', schoolId],
    queryFn: () => getSchoolPayments(schoolId, { limit: PAYMENTS_PAGE }),
    enabled: canRead,
    staleTime: 60_000,
  })
  const taken = takenToday(payments.data?.items ?? [], today, dayOf)
  const switches = useFinanceSwitches(schoolId, { canRead })
  const delivers = switches.state === 'ready' && !!switches.data?.finDeliveryStatus
  const delivery = usePaperDelivery(schoolId, 'receipt', taken.map((p) => p.id), { canRead: canRead && delivers })
  const unsent = delivery.state === 'ready' ? unsentOf(taken, delivery.data ?? []) : null
  return { payments, taken, switches, delivers, delivery, unsent }
}
