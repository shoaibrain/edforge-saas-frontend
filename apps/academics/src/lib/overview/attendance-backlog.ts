/**
 * The Academics overview's "Past days not marked" (#1628 R4B-4): the school
 * days in the school's backlog window with classrooms that owed attendance
 * and have none, newest first, each classroom named as the Classrooms list
 * names it. A day with nothing missing is left out.
 */
import type { AttendanceBacklogResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'

export interface BacklogRoom {
  sectionId: string
  name: string
  teacher: string | null
}

export interface BacklogDay {
  date: string
  rooms: BacklogRoom[]
}

export type Backlog =
  /** The window was read: `days` is empty when every classroom is marked. */
  | { state: 'ready'; days: BacklogDay[]; missing: number; classrooms: number; windowDays: number }
  /** The server said the window could not be read right now (503 ATTENDANCE_BACKLOG_UNAVAILABLE). */
  | { state: 'unavailable' }
  /** Not asked, still answering, refused, or a server without the view: nothing is shown. */
  | { state: 'none' }

type Section = AttendanceBacklogResponseDto['days'][number]['sections'][number]

const roomName = (s: Section) => s.sectionName || `${s.courseName ?? ''} ${s.sectionNumber ?? ''}`.trim() || s.sectionId

export function backlogOf(data: AttendanceBacklogResponseDto | undefined, error: unknown): Backlog {
  if (error) return readApiError(error).code === 'ATTENDANCE_BACKLOG_UNAVAILABLE' ? { state: 'unavailable' } : { state: 'none' }
  if (!data || data.view !== 'backlog' || !Array.isArray(data.days)) return { state: 'none' }
  const days = data.days
    .filter((d) => d.sections.length > 0)
    .map((d) => ({
      date: d.date,
      rooms: d.sections
        .map((s) => ({ sectionId: s.sectionId, name: roomName(s), teacher: s.teacherName ?? null }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
  /** Classroom-days, each classroom once per day; `classrooms` counts each classroom once overall. */
  const missing = days.reduce((sum, d) => sum + d.rooms.length, 0)
  const classrooms = new Set(days.flatMap((d) => d.rooms.map((r) => r.sectionId))).size
  return { state: 'ready', days, missing, classrooms, windowDays: data.windowDays }
}
