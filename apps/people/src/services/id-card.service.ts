/** The staff ID card as the server prints it, in the school's brand, with its check code. */
import { api } from '../lib/api'

export async function staffIdCardPdf(schoolId: string, staffId: string): Promise<Blob> {
  // Without this `Accept`, API Gateway hands the PDF back as base64 text.
  const response = await api.get<Blob>('/academics/staff-id-cards.pdf', {
    params: { schoolId, staff: staffId, layout: 'single' },
    responseType: 'blob',
    headers: { Accept: 'application/pdf' },
  })
  return response.data
}
