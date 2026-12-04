/**
 * Whether an open school has made its first course, staff member, classroom,
 * student and fee: one row from each list, so the next-steps checklist
 * reports what exists rather than what was ticked.
 */
import { apiGet } from '../lib/api'

export const NEXT_STEPS = ['courses', 'staff', 'classrooms', 'students', 'fees'] as const
export type NextStep = (typeof NEXT_STEPS)[number]

/** Where each step's first record is made. */
export const NEXT_STEP_PATH: Record<NextStep, string> = {
  courses: '/academics/curriculum/create',
  staff: '/people/staff/new',
  classrooms: '/academics/classrooms/create',
  students: '/academics/students/new',
  fees: '/finance/configuration/fee-structures/new',
}

const listOf = (step: NextStep, schoolId: string): [string, Record<string, unknown>] => {
  switch (step) {
    case 'courses':
      return ['/academics/courses', { schoolId, isActive: true }]
    case 'staff':
      return ['/staff', { schoolId }]
    case 'classrooms':
      return ['/academics/sections', { schoolId, isActive: true }]
    case 'students':
      return ['/academics/students', { schoolId }]
    case 'fees':
      return [`/finance/schools/${schoolId}/fee-structures`, {}]
  }
}

export async function hasFirstRecord(step: NextStep, schoolId: string): Promise<boolean> {
  const [path, params] = listOf(step, schoolId)
  const res = await apiGet<{ items?: unknown[] } | unknown[]>(path, { ...params, limit: 1 })
  return Array.isArray(res) ? res.length > 0 : (res?.items?.length ?? 0) > 0
}
