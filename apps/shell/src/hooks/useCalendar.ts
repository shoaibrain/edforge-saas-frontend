/**
 * Query keys of the school calendar. The year planner reads its marks under
 * `calendarKeys.dates`, and its term and holiday writes invalidate them.
 */

export const calendarKeys = {
  all: ['calendar'] as const,
  calendars: (schoolId: string) => [...calendarKeys.all, 'calendars', schoolId] as const,
  dates: (schoolId: string) => [...calendarKeys.all, 'dates', schoolId] as const,
  dateList: (schoolId: string, params?: Record<string, unknown>) => [...calendarKeys.dates(schoolId), 'list', params] as const,
  date: (schoolId: string, date: string) => [...calendarKeys.dates(schoolId), date] as const,
  stats: (schoolId: string, yearId: string) => [...calendarKeys.all, 'stats', schoolId, yearId] as const,
  sessions: (schoolId: string) => [...calendarKeys.all, 'sessions', schoolId] as const,
  sessionList: (schoolId: string, yearId?: string) => [...calendarKeys.sessions(schoolId), 'list', yearId] as const,
}
