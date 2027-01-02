/**
 * The receipt's PDF, fetched once the page has its receipt and kept only while
 * the page is open, so Share and Print still work with no connection. A failed
 * fetch changes nothing: both then ask the server as they always have.
 */
import { useQuery } from '@tanstack/react-query'
import { paymentsService } from '@edforge/finance-services'

export function useKeptReceiptPdf(schoolId: string, paymentId: string | undefined, standing: string, online: boolean) {
  return useQuery({
    // `standing` changes when the payment is voided or refunded, so a stale paper is never kept.
    queryKey: ['finance', 'receipt-pdf', schoolId, paymentId, standing],
    queryFn: () => paymentsService.downloadReceiptPdf(paymentId!, schoolId),
    enabled: !!schoolId && !!paymentId && online,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}
