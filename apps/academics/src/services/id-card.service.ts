/** Student ID cards as the server prints them, one classroom at a time. */
import { api } from '../lib/api'
import { withJsonErrorBody } from './academics.service'

export interface IdCardPrintRequest {
  schoolId: string
  sectionId: string
  /** Only these students; the whole classroom when left out. */
  studentIds?: readonly string[]
  layout: 'sheet' | 'single'
  /** The server's default is the end of the classroom's academic year. */
  validUntil?: string
}

export async function studentIdCardsPdf({ schoolId, sectionId, studentIds, layout, validUntil }: IdCardPrintRequest): Promise<Blob> {
  try {
    // Without this `Accept`, API Gateway hands the PDF back as base64 text.
    const response = await api.get<Blob>(`/academics/sections/${sectionId}/id-cards.pdf`, {
      params: { schoolId, students: studentIds?.join(','), layout, validUntil },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
    return response.data
  } catch (err) {
    throw await withJsonErrorBody(err)
  }
}
