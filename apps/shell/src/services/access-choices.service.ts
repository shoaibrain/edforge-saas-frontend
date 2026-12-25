import { apiGet, apiPatch } from '@edforge/api-client'

export type AccessQuestion = 'staffSignIns' | 'results' | 'notices'

export interface AccessChoices {
  schoolId: string
  version: number
  updatedAt?: string
  updatedBy?: string
  questions: Array<{ question: AccessQuestion; choices: string[]; default: string; answer: string | null }>
}

const path = (schoolId: string) => `/schools/${schoolId}/access-choices`

export const getAccessChoices = (schoolId: string) => apiGet<AccessChoices>(path(schoolId))

export const saveAccessChoices = (schoolId: string, version: number, answers: Record<string, string | null>) =>
  apiPatch<AccessChoices>(path(schoolId), { version, answers })
