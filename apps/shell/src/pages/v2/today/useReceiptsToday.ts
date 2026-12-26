/** Today's payments and which of their receipts were never sent: the accountant's Today and Search read the same ones. */
import { useQuery } from '@tanstack/react-query'
import { schoolDayOf } from '@edforge/date-utils'
import { drainPages, getSchoolPayments, paymentKeys, useFinanceSwitches, usePaperDelivery } from '@edforge/finance-services'
import { takenToday, unsentOf } from './model/accountant-today'

const PAGE = 100
/** A day this long fails the read: a count from part of it would be too low. */
const MAX_PAGES = 30

/** A stamp's date at the school. */
export function dayIn(timeZone: string | undefined) {
  return (iso: string) => schoolDayOf(iso, timeZone) ?? ''
}

/** Every payment in this status taken since `today` began. The server lists the newest first. */
export const takenSince = (schoolId: string, status: 'completed' | 'partially_refunded', today: string, dayOf: (iso: string) => string) =>
  drainPages(async (cursor) => {
    const page = await getSchoolPayments(schoolId, { status, limit: PAGE, ...(cursor ? { cursor } : {}) })
    const oldest = page.items.at(-1)?.paidAt
    return oldest && dayOf(oldest) < today ? { ...page, hasMore: false } : page
  }, { maxPages: MAX_PAGES, keyOf: (payment) => payment.id })

export function useReceiptsToday(schoolId: string, today: string, dayOf: (iso: string) => string, canRead: boolean) {
  const payments = useQuery({
    // Under the payment keys, so a payment taken, voided or refunded reads it again.
    queryKey: [...paymentKeys.all, 'today', schoolId, today],
    // The list comes ordered by status, then date, so money taken is read status by status:
    // one unfiltered page can hold only old refunds and waiting payments.
    queryFn: async () => (await Promise.all((['completed', 'partially_refunded'] as const).map((status) => takenSince(schoolId, status, today, dayOf)))).flat(),
    enabled: canRead,
    staleTime: 60_000,
  })
  const taken = takenToday(payments.data ?? [], today, dayOf)
  const switches = useFinanceSwitches(schoolId, { canRead })
  const delivers = switches.state === 'ready' && !!switches.data?.finDeliveryStatus
  const delivery = usePaperDelivery(schoolId, 'receipt', taken.map((p) => p.id), { canRead: canRead && delivers })
  const unsent = delivery.state === 'ready' ? unsentOf(taken, delivery.data ?? []) : null
  return { payments, taken, switches, delivers, delivery, unsent }
}
