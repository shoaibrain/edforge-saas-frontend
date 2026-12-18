/**
 * Calendar Service
 *
 * API service functions for Calendar domain CRUD operations.
 * Covers Calendars, CalendarDates, Calendar Generation, and Academic Sessions.
 */

import { apiGet, apiPost, apiPatch, apiDelete } from '../lib/api'
import type { ExtraConfig } from '@edforge/api-client'
import type {
  CalendarDateResponseDto,
  CalendarDateListResponseDto,
  GenerateCalendarDto,
  CalendarBlockListItemDto,
  CalendarBlockListResponseDto,
  CalendarBlockResponseDto,
  CreateCalendarBlockDto,
  UpdateCalendarBlockDto,
} from '@aibrains/shared-types'
import type {
  BulkUpdateCalendarDatesDto,
  BulkUpdateCalendarDatesResponse,
  CalendarBlockDeleteResponse,
  UpdateCalendarDateDto,
} from '@edforge/types/scheduling'

// ============================================================================
// CALENDAR DATE
// ============================================================================

export async function getCalendarDates(
  schoolId: string,
  params: {
    /** Without it, the school's dates in every year. */
    academicYearId?: string
    startDate?: string
    endDate?: string
    eventType?: string
    isInstructionalDay?: boolean
    limit?: number
    cursor?: string
  }
): Promise<CalendarDateListResponseDto & { cursor?: string }> {
  return apiGet<CalendarDateListResponseDto & { cursor?: string }>(
    `/schools/${schoolId}/calendar-dates`,
    params as Record<string, unknown>
  )
}

/** Sets the date's own bell, or with `null` clears it so the default bell applies again. */
export async function patchCalendarDateBell(
  schoolId: string,
  date: string,
  bellScheduleId: string | null,
  config?: ExtraConfig
): Promise<CalendarDateResponseDto> {
  return apiPatch<CalendarDateResponseDto, Pick<UpdateCalendarDateDto, 'bellScheduleId'>>(
    `/schools/${schoolId}/calendar-dates/${date}`,
    { bellScheduleId },
    config
  )
}

/** One change over listed `dates` or a `from`–`to` range; days without a calendar row are skipped. */
export async function bulkUpdateCalendarDates(
  schoolId: string,
  body: BulkUpdateCalendarDatesDto,
  config?: ExtraConfig
): Promise<BulkUpdateCalendarDatesResponse> {
  return apiPost<BulkUpdateCalendarDatesResponse, BulkUpdateCalendarDatesDto>(
    `/schools/${schoolId}/calendar-dates/bulk-update`,
    body,
    config
  )
}

// ============================================================================
// CALENDAR GENERATION
// ============================================================================

export interface GenerateCalendarResult {
  calendarId: string
  totalDays: number
  instructionalDays: number
  holidays: number
  weekends: number
  warnings: string[]
  sessions: Array<{ sessionId: string; sessionName: string; instructionalDays: number }>
}

/** The server resolves the school week from the school's configuration (#1604 CF-01). */
export type GenerateCalendarBody = Pick<GenerateCalendarDto, 'startDate' | 'endDate' | 'holidays'> & {
  mode?: GenerateCalendarDto['mode']
}

// ============================================================================
// LOCALE HOLIDAYS
// ============================================================================

export interface LocaleHolidayResponse {
  locale: string
  supported: boolean
  holidays: Array<{ date: string; name: string; eventType: string }>
  supportedLocales: string[]
}

// ============================================================================
// CALENDAR BLOCKS
// ============================================================================
// A block (a holiday, a break, an exam week) writes one CalendarDate per day
// it covers, so the ADR-04 ledger and /calendar see it. Blocks are top-level:
// `schoolId` is in the body on create and a query parameter otherwise.

const BLOCK_PAGE = 200
const BLOCK_PAGES = 5

/** GET /calendar-blocks?schoolId&academicYearId: every block of a year, a few pages at most. */
export async function listCalendarBlocks(schoolId: string, academicYearId: string): Promise<CalendarBlockListItemDto[]> {
  const items: CalendarBlockListItemDto[] = []
  let cursor: string | undefined
  for (let page = 0; page < BLOCK_PAGES; page++) {
    const res = await apiGet<CalendarBlockListResponseDto>('/calendar-blocks', { schoolId, academicYearId, limit: BLOCK_PAGE, ...(cursor && { cursor }) })
    items.push(...(res.items ?? []))
    if (!res.hasMore || !res.cursor) break
    cursor = res.cursor
  }
  return items
}

/** POST /calendar-blocks (the school and year are in the body). */
export async function createCalendarBlock(data: CreateCalendarBlockDto, config?: ExtraConfig): Promise<CalendarBlockResponseDto> {
  return apiPost<CalendarBlockResponseDto, CreateCalendarBlockDto>('/calendar-blocks', data, config)
}

/** PATCH /calendar-blocks/:id?schoolId: the name and descriptor only; the dates and event type can't change. */
export async function updateCalendarBlock(schoolId: string, blockId: string, data: UpdateCalendarBlockDto, config?: ExtraConfig): Promise<CalendarBlockResponseDto> {
  return apiPatch<CalendarBlockResponseDto, UpdateCalendarBlockDto>(`/calendar-blocks/${blockId}?schoolId=${encodeURIComponent(schoolId)}`, data, config)
}

/** DELETE /calendar-blocks/:id?schoolId: the block and every day it wrote. */
export async function deleteCalendarBlock(schoolId: string, blockId: string, config?: ExtraConfig): Promise<CalendarBlockDeleteResponse> {
  return apiDelete<CalendarBlockDeleteResponse>(`/calendar-blocks/${blockId}?schoolId=${encodeURIComponent(schoolId)}`, config)
}
