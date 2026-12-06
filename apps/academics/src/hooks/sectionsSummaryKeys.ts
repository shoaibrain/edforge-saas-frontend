/**
 * NET-1 (#752): the sections summary's cache keys, on their own so the
 * attendance writes can invalidate the summary without importing the
 * sections hooks. They sit under `sectionKeys.all` (`['sections']`).
 */
import type { SectionsSummaryQueryDto } from '@aibrains/shared-types'

export const sectionsSummaryKeys = {
  all: ['sections', 'summary'] as const,
  query: (query: SectionsSummaryQueryDto) => [...sectionsSummaryKeys.all, query] as const,
}
