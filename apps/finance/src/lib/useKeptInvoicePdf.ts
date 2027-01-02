/**
 * The invoice's PDF, fetched once the page has its invoice and kept only while
 * the page is open, so Share and Print still work with no connection. With one,
 * they ask the server, and `keep` takes each fresh paper in place of the copy.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { downloadInvoicePdf } from '@edforge/finance-services'

export function useKeptInvoicePdf(schoolId: string, invoiceId: string, standing: string, online: boolean) {
  const client = useQueryClient()
  // `standing` changes when the invoice is paid, credited or voided, so that paper is fetched again.
  const queryKey = ['finance', 'invoice-pdf', schoolId, invoiceId, standing]
  const query = useQuery({
    queryKey,
    queryFn: () => downloadInvoicePdf(schoolId, invoiceId),
    enabled: !!schoolId && !!invoiceId && online,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  return { data: query.data, isError: query.isError, retry: () => void query.refetch(), keep: (blob: Blob) => void client.setQueryData(queryKey, blob) }
}
