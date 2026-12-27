/** The school a school-scoped request names. The server refuses one without it from everyone but a tenant admin. */
export function requireSchool(schoolId: string | null | undefined): string {
  if (!schoolId) throw new Error('No school is chosen')
  return schoolId
}
