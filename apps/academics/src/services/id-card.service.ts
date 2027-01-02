/** Student ID cards as the server prints them, one class at a time. */
import { api } from '../lib/api'

export async function studentIdCardsPdf(schoolId: string, sectionId: string, studentIds: readonly string[]): Promise<Blob> {
  // Without this `Accept`, API Gateway hands the PDF back as base64 text.
  const response = await api.get<Blob>(`/academics/sections/${sectionId}/id-cards.pdf`, { params: { schoolId, students: studentIds.join(','), layout: 'sheet' }, responseType: 'blob', headers: { Accept: 'application/pdf' } })
  return response.data
}
