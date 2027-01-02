import type { ReactNode } from 'react'
import type { IdCardPrintRequest } from '../../../services/id-card.service'

/**
 * Where the preview of the cards goes: page 1 of the server's own PDF for this request, never a
 * drawing of a card in the browser. Empty until the shared server-PDF preview exists. Note for
 * whoever fills it: `id-cards.pdf` records a print and, with check codes on, withdraws the
 * students' earlier cards, so the preview needs a server read that does neither.
 */
export function IdCardPdfPreviewSlot(_props: { request: IdCardPrintRequest }): ReactNode {
  return null
}
