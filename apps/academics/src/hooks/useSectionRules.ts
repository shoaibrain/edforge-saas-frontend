/**
 * The server's classroom checks: the rules dry run, the identifier check,
 * busy periods across the school, what belongs to a classroom, and the
 * school's grade report.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  checkSection,
  getSectionAvailability,
  getSectionGradeMismatches,
  getSectionIdentifierAvailability,
  getSectionImpact,
} from '../services/academics.service'
import type { CheckSectionRequest, SectionAvailabilityQuery, SectionIdentifierAvailabilityQuery } from '../types/wave1'

export const sectionRuleKeys = {
  all: ['sectionRules'] as const,
  check: (body: CheckSectionRequest | null) => [...sectionRuleKeys.all, 'check', body] as const,
  identifier: (query: SectionIdentifierAvailabilityQuery | null) => [...sectionRuleKeys.all, 'identifier', query] as const,
  availability: (query: SectionAvailabilityQuery | null) => [...sectionRuleKeys.all, 'availability', query] as const,
  impact: (sectionId: string) => [...sectionRuleKeys.all, 'impact', sectionId] as const,
  gradeMismatches: (schoolId: string, yearId: string) => [...sectionRuleKeys.all, 'gradeMismatches', schoolId, yearId] as const,
}

/** Every classroom rule for a draft; null asks nothing. The last answer stays while the next one loads. */
export function useSectionCheck(body: CheckSectionRequest | null) {
  return useQuery({
    queryKey: sectionRuleKeys.check(body),
    queryFn: () => checkSection(body as CheckSectionRequest),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    retry: false,
  })
}

export function useSectionIdentifierAvailability(query: SectionIdentifierAvailabilityQuery | null) {
  return useQuery({
    queryKey: sectionRuleKeys.identifier(query),
    queryFn: () => getSectionIdentifierAvailability(query as SectionIdentifierAvailabilityQuery),
    enabled: query !== null,
    staleTime: 30 * 1000,
    retry: false,
  })
}

export function useSectionAvailability(query: SectionAvailabilityQuery | null) {
  return useQuery({
    queryKey: sectionRuleKeys.availability(query),
    queryFn: () => getSectionAvailability(query as SectionAvailabilityQuery),
    enabled: query !== null,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    retry: false,
  })
}

export function useSectionImpact(sectionId: string, schoolId: string, enabled: boolean) {
  return useQuery({
    queryKey: sectionRuleKeys.impact(sectionId),
    queryFn: () => getSectionImpact(sectionId, schoolId),
    enabled: enabled && !!sectionId && !!schoolId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function useSectionGradeMismatches(schoolId: string, academicYearId: string | undefined) {
  return useQuery({
    queryKey: sectionRuleKeys.gradeMismatches(schoolId, academicYearId ?? ''),
    queryFn: () => getSectionGradeMismatches(schoolId, academicYearId),
    enabled: !!schoolId && !!academicYearId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}
