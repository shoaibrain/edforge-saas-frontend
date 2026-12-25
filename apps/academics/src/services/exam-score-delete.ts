/**
 * DELETE /academics/exams/{examId}/scores/{scoreId}, naming the version read,
 * so a row someone else changed since isn't emptied.
 */
import { apiDelete } from '../lib/api'

export async function deleteReadScore(examId: string, scoreId: string, schoolId: string, expectedVersion?: number): Promise<void> {
  const version = expectedVersion ? `&expectedVersion=${expectedVersion}` : ''
  await apiDelete<void>(`/academics/exams/${examId}/scores/${scoreId}?schoolId=${encodeURIComponent(schoolId)}${version}`)
}
