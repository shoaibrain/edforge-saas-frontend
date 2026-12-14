import { readApiError } from '@edforge/api-client'
import { apiGet } from '../lib/api'

/**
 * The school's setup problems (FE#1050, edforge#1735/#1736):
 * `GET /academics/sections?schoolId=&view=attention`. Mirrors the backend's
 * `SectionAttentionResponseDto` until the shared-types release that carries it.
 */
export type AttentionKind =
  | 'inactive_teacher'
  | 'no_meetings'
  | 'no_teacher'
  | 'untimed_period'
  | 'teacher_clash'
  | 'no_days_off'
  | 'small_roster'
  | 'tax_ids'
  | 'grading_unconfirmed'
  | 'exam_not_ready'

export interface AttentionSection {
  sectionId: string
  name: string
  gradeLevels: string[]
  enrolled?: number
}

interface Base {
  /** `blocker`: classes cannot run as planned; `check`: may be intended, the admin confirms. */
  severity: 'blocker' | 'check'
  sections: AttentionSection[]
}

export type AttentionItem =
  | (Base & { kind: 'inactive_teacher'; staffId: string; staffName: string | null; employmentStatus: string })
  | (Base & { kind: 'no_meetings' })
  | (Base & { kind: 'no_teacher' })
  | (Base & { kind: 'untimed_period'; classPeriodId: string; periodName: string | null; bellScheduleId: string | null; bellName: string | null; weekdays: number[] })
  | (Base & { kind: 'teacher_clash'; staffId: string; staffName: string | null; periodName: string | null; weekdays: number[] })
  | (Base & { kind: 'no_days_off'; academicYearId: string })
  | (Base & { kind: 'small_roster'; sectionNumber: string; groupSize: number })
  | (Base & { kind: 'tax_ids'; pan: TaxIdState; vat: TaxIdState })
  | (Base & { kind: 'grading_unconfirmed'; policyId: string | null; policyName: string | null; passMark: number | null })
  | (Base & { kind: 'exam_not_ready'; examId: string; examName: string; startDate: string; papers: number; status: string })

export type TaxIdState = 'missing' | 'placeholder' | 'ok'

export interface SetupAttention {
  schoolId: string
  academicYearId: string | null
  checkedDates: string[]
  items: AttentionItem[]
  unchecked: AttentionKind[]
}

/**
 * null when the server cannot answer the question: no current year (404), or
 * a server that does not have the check yet (400 for an unknown view).
 */
export async function getSetupAttention(schoolId: string): Promise<SetupAttention | null> {
  try {
    return await apiGet<SetupAttention>('/academics/sections', { schoolId, view: 'attention' })
  } catch (err) {
    const status = readApiError(err).status
    if (status === 404 || status === 400) return null
    throw err
  }
}
