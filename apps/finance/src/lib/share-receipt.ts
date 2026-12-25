/**
 * Share a receipt PDF the way a phone shares a file (#717 spec §5.2): one
 * request on tap, then the system share sheet (Viber, WhatsApp, Messenger,
 * Bluetooth on Android). Where the browser cannot share files, the same PDF
 * downloads instead.
 */
import { useMutation } from '@tanstack/react-query'
import { downloadInvoicePdf, paymentsService, usePdfErrorToast } from '@edforge/finance-services'

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

type ShareNavigator = Navigator & {
  canShare?: (data: { files?: File[] }) => boolean
  share?: (data: { files?: File[]; title?: string }) => Promise<void>
}

export function receiptFileName(paymentId: string, receiptNumber?: string | null): string {
  return `${receiptNumber || `receipt-${paymentId.slice(0, 8)}`}.pdf`
}

function canShareFile(file: File, nav: ShareNavigator = navigator): boolean {
  return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    a.remove()
    URL.revokeObjectURL(url)
  }, 100)
}

/** Shares the PDF when the device can, downloads it otherwise. A dismissed share sheet is not an error. */
export async function shareOrDownloadPdf(blob: Blob, fileName: string, title: string, nav: ShareNavigator = navigator): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: 'application/pdf' })
  if (canShareFile(file, nav)) {
    try {
      await nav.share!({ files: [file], title })
      return 'shared'
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'cancelled'
      throw err
    }
  }
  download(file)
  return 'downloaded'
}

export function useShareReceipt() {
  const showPdfError = usePdfErrorToast()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (vars: { paymentId: string; schoolId: string; receiptNumber?: string | null; title: string }) => {
      const blob = await paymentsService.downloadReceiptPdf(vars.paymentId, vars.schoolId)
      return shareOrDownloadPdf(blob, receiptFileName(vars.paymentId, vars.receiptNumber), vars.title)
    },
    onError: (error) => showPdfError(error, 'receipt'),
  })
}

export function useShareInvoice() {
  const showPdfError = usePdfErrorToast()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (vars: { schoolId: string; invoiceId: string; invoiceNumber: string; title: string }) =>
      shareOrDownloadPdf(await downloadInvoicePdf(vars.schoolId, vars.invoiceId), `${vars.invoiceNumber || 'invoice'}.pdf`, vars.title),
    onError: (error) => showPdfError(error, 'invoice'),
  })
}
