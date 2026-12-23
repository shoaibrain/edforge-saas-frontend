/**
 * Guardian forms (acadGuardianForms, #2200 handoff 1.3). The school writes a
 * form (leaders and office staff), families answer once per child and may
 * change the answer until the due date; leaders, office staff and teachers
 * read the answers.
 */
import type {
  CreateGuardianFormDto,
  GuardianFormListDto,
  GuardianFormResponseDto,
  GuardianFormResponsesListDto,
  GuardianFormResponsesQueryDto,
  GuardianFormStudentResponseDto,
  SubmitGuardianFormResponseDto,
  UpdateGuardianFormDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, apiPut, type RoleContext } from '../index'

export type GuardianForm = GuardianFormResponseDto
export type GuardianFormAnswers = GuardianFormStudentResponseDto

export const guardianFormKeys = {
  all: ['guardian-forms'] as const,
  list: (schoolId: string, roleContext?: RoleContext) => ['guardian-forms', 'list', schoolId, roleContext ?? null] as const,
  one: (schoolId: string, formId: string, roleContext?: RoleContext) => ['guardian-forms', 'one', schoolId, formId, roleContext ?? null] as const,
  answer: (schoolId: string, formId: string, studentId: string) => ['guardian-forms', 'answer', schoolId, formId, studentId] as const,
  responses: (schoolId: string, formId: string, state: string) => ['guardian-forms', 'responses', schoolId, formId, state] as const,
}

const path = (formId?: string) => `/academics/forms${formId ? `/${encodeURIComponent(formId)}` : ''}`

export function listGuardianForms(schoolId: string, roleContext?: RoleContext, from?: string): Promise<GuardianFormListDto> {
  return apiGet<GuardianFormListDto>(path(), { schoolId, ...(from ? { from } : {}) }, { meta: { roleContext } })
}

export function getGuardianForm(schoolId: string, formId: string, roleContext?: RoleContext): Promise<GuardianForm> {
  return apiGet<GuardianForm>(path(formId), { schoolId }, { meta: { roleContext } })
}

export function createGuardianForm(schoolId: string, body: CreateGuardianFormDto): Promise<GuardianForm> {
  return apiPost<GuardianForm, CreateGuardianFormDto>(`${path()}?schoolId=${encodeURIComponent(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}

export function updateGuardianForm(schoolId: string, formId: string, body: UpdateGuardianFormDto): Promise<GuardianForm> {
  return apiPatch<GuardianForm, UpdateGuardianFormDto>(`${path(formId)}?schoolId=${encodeURIComponent(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}

export function listGuardianFormResponses(schoolId: string, formId: string, q: Omit<GuardianFormResponsesQueryDto, 'schoolId'>): Promise<GuardianFormResponsesListDto> {
  return apiGet<GuardianFormResponsesListDto>(`${path(formId)}/responses`, { schoolId, ...q }, { meta: { roleContext: 'Staff' } })
}

export function getGuardianFormAnswer(schoolId: string, formId: string, studentId: string, roleContext?: RoleContext): Promise<GuardianFormAnswers> {
  return apiGet<GuardianFormAnswers>(`${path(formId)}/responses/${encodeURIComponent(studentId)}`, { schoolId }, { meta: { roleContext } })
}

export function submitGuardianFormAnswer(
  schoolId: string,
  formId: string,
  studentId: string,
  body: SubmitGuardianFormResponseDto,
): Promise<GuardianFormAnswers> {
  return apiPut<GuardianFormAnswers, SubmitGuardianFormResponseDto>(
    `${path(formId)}/responses/${encodeURIComponent(studentId)}?schoolId=${encodeURIComponent(schoolId)}`,
    body,
    { meta: { roleContext: 'Parent' } },
  )
}
