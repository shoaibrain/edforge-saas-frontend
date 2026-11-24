/**
 * The server's course checks: the rules dry run, the code check, what a
 * change to a course touches, this year's use per course, and the
 * archetype's curriculum bands.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getCourseCodeAvailability,
  getCourseImpact,
  getCourseUsage,
  getGradeLevelRules,
  validateCourse,
} from '../services/academics.service'
import type { ValidateCourseRequest } from '../types/wave1'

export const courseRuleKeys = {
  all: ['courseRules'] as const,
  validate: (body: ValidateCourseRequest | null) => [...courseRuleKeys.all, 'validate', body] as const,
  code: (schoolId: string, code: string) => [...courseRuleKeys.all, 'code', schoolId, code] as const,
  impact: (courseId: string, schoolId: string) => [...courseRuleKeys.all, 'impact', courseId, schoolId] as const,
  usage: (schoolId: string, yearId: string) => [...courseRuleKeys.all, 'usage', schoolId, yearId] as const,
  gradeLevelRules: (schoolId: string) => [...courseRuleKeys.all, 'gradeLevelRules', schoolId] as const,
}

/** Every course rule for a draft; null asks nothing. The last answer stays while the next one loads. */
export function useCourseValidation(body: ValidateCourseRequest | null) {
  return useQuery({
    queryKey: courseRuleKeys.validate(body),
    queryFn: () => validateCourse(body as ValidateCourseRequest),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    retry: false,
  })
}

export function useCourseCodeAvailability(schoolId: string, code: string, enabled: boolean) {
  return useQuery({
    queryKey: courseRuleKeys.code(schoolId, code),
    queryFn: () => getCourseCodeAvailability(schoolId, code),
    enabled: enabled && !!schoolId && !!code,
    staleTime: 30 * 1000,
    retry: false,
  })
}

export function useCourseImpact(courseId: string, schoolId: string, enabled = true) {
  return useQuery({
    queryKey: courseRuleKeys.impact(courseId, schoolId),
    queryFn: () => getCourseImpact(courseId, schoolId),
    enabled: enabled && !!courseId && !!schoolId,
    retry: false,
  })
}

export function useCourseUsage(schoolId: string, yearId: string | undefined) {
  return useQuery({
    queryKey: courseRuleKeys.usage(schoolId, yearId ?? ''),
    queryFn: () => getCourseUsage(schoolId, yearId as string),
    enabled: !!schoolId && !!yearId,
    staleTime: 2 * 60 * 1000,
    retry: false,
  })
}

export function useGradeLevelRules(schoolId: string) {
  return useQuery({
    queryKey: courseRuleKeys.gradeLevelRules(schoolId),
    queryFn: () => getGradeLevelRules(schoolId),
    enabled: !!schoolId,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
}
