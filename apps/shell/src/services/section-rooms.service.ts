import { apiGet, apiPatch } from '../lib/api'

/** The section fields the rooms page reads: where a class meets and which course it belongs to. */
export interface RoomSectionDto {
  sectionId: string
  sectionName?: string
  sectionNumber?: string
  courseId?: string
  courseName?: string
  locationId?: string
  isActive?: boolean
  status?: 'open' | 'closed'
}

interface SectionPage {
  items: RoomSectionDto[]
  hasMore?: boolean
  lastEvaluatedKey?: string
}

/** Every classroom of the current year, all pages. Closed and soft-deleted rows are dropped by the caller. */
export async function getYearSections(schoolId: string, academicYearId: string): Promise<RoomSectionDto[]> {
  const all: RoomSectionDto[] = []
  let cursor: string | undefined
  for (let i = 0; i < 20; i++) {
    const page = await apiGet<SectionPage>('/academics/sections', {
      schoolId,
      academicYearId,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    })
    all.push(...page.items)
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
    if (!cursor) break
  }
  return all
}

/** PATCH a classroom's room. The server keeps every other field. */
export async function moveSectionToLocation(schoolId: string, sectionId: string, locationId: string): Promise<void> {
  await apiPatch(`/academics/sections/${encodeURIComponent(sectionId)}?schoolId=${encodeURIComponent(schoolId)}`, { locationId })
}
