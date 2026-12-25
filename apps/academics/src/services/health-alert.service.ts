import { apiGet } from '../lib/api'

/** One short line staff must know about a student; `record` until the nurse writes it. */
export interface HealthAlertItem {
  studentId: string
  alert: string
  source: 'nurse' | 'record'
  updatedAt?: string
  updatedByName?: string
}

/** GET /academics/schools/:schoolId/health-alerts?studentId= */
export async function getHealthAlert(schoolId: string, studentId: string): Promise<HealthAlertItem | null> {
  const res = await apiGet<{ items: HealthAlertItem[] }>(`/academics/schools/${schoolId}/health-alerts`, { studentId })
  return res.items.find((item) => item.studentId === studentId) ?? null
}
