/** The exam's printed papers: the schedule and the testing tickets of one class. */
import { api } from '../lib/api'

export async function examPdf(examId: string, schoolId: string, kind: 'routine' | 'admit-cards', sectionId?: string): Promise<Blob> {
  // Without this `Accept`, API Gateway hands the PDF back as base64 text.
  const response = await api.get<Blob>(`/academics/exams/${examId}/${kind}.pdf`, { params: { schoolId, sectionId }, responseType: 'blob', headers: { Accept: 'application/pdf' } })
  return response.data
}
