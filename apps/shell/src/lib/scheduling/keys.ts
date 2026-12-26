export const bellScheduleKeys = {
  all: ['bell-schedules'] as const,
  list: (schoolId: string) => [...bellScheduleKeys.all, 'list', schoolId] as const,
  effectiveOn: (schoolId: string, date: string) => [...bellScheduleKeys.list(schoolId), 'effective-on', date] as const,
  detail: (schoolId: string, bellScheduleId: string) => [...bellScheduleKeys.list(schoolId), bellScheduleId] as const,
}

export const shiftProfileKeys = {
  all: ['shift-profile'] as const,
  school: (schoolId: string) => [...shiftProfileKeys.all, schoolId] as const,
  day: (schoolId: string, date: string, gradeLevel?: string) =>
    [...shiftProfileKeys.school(schoolId), date, gradeLevel ?? 'all'] as const,
  range: (schoolId: string, from: string, to: string) => [...shiftProfileKeys.school(schoolId), 'range', from, to] as const,
}

export const timetableKeys = {
  all: ['timetable'] as const,
  school: (schoolId: string) => [...timetableKeys.all, schoolId] as const,
  schoolDay: (schoolId: string, date: string) => [...timetableKeys.school(schoolId), date, 'school'] as const,
}

export const attentionKeys = {
  all: ['setup-attention'] as const,
  school: (schoolId: string) => [...attentionKeys.all, schoolId] as const,
}
