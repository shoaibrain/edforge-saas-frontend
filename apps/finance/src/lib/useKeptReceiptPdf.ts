/**
 * The receipt's PDF, fetched once the page has its receipt and kept only while
 * the page is open, so Share and Print still work with no connection. With one,
 * they ask the server, and `keep` takes each fresh paper in place of the copy.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { paymentsService } from '@edforge/finance-services'

export function useKeptReceiptPdf(schoolId: string, paymentId: string | undefined, standing: string, online: boolean) {
  const client = useQueryClient()
  // `standing` changes when the payment is voided or refunded, so that paper is fetched again.
  const queryKey = ['finance', 'receipt-pdf', schoolId, paymentId, standing]
  const query = useQuery({
    queryKey,
    queryFn: () => paymentsService.downloadReceiptPdf(paymentId!, schoolId),
    enabled: !!schoolId && !!paymentId && online,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  return { data: query.data, isError: query.isError, keep: (blob: Blob) => void client.setQueryData(queryKey, blob), retry: () => void query.refetch() }
}
