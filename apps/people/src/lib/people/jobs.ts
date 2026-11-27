/**
 * Two role lists that never merge: the job on the staff record
 * (`staffRoleSchema`) and the sign-in role on the school membership
 * (`abacSchoolRoleSchema`). A job suggests a sign-in role; the operator can
 * change it. What a sign-in role can do lives in Settings › Roles.
 */
import type { StaffRole } from '@aibrains/shared-types'

export type JobFamily = 'teaching' | 'leadership' | 'office' | 'care'

export const JOB_FAMILIES: ReadonlyArray<{ family: JobFamily; hue: 'violet' | 'orange' | 'gold' | 'teal'; jobs: StaffRole[] }> = [
  { family: 'teaching', hue: 'violet', jobs: ['teacher', 'substitute'] },
  { family: 'leadership', hue: 'orange', jobs: ['principal', 'vice_principal'] },
  { family: 'office', hue: 'gold', jobs: ['admin_staff', 'it_staff', 'contractor'] },
  { family: 'care', hue: 'teal', jobs: ['counselor', 'nurse', 'librarian', 'support_staff'] },
]

export function familyOf(job: string): JobFamily {
  return JOB_FAMILIES.find((f) => (f.jobs as string[]).includes(job))?.family ?? 'office'
}

export const SIGN_IN_ROLES = ['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse'] as const
export type SignInRole = (typeof SIGN_IN_ROLES)[number]

const SUGGESTED: Partial<Record<StaffRole, SignInRole>> = {
  teacher: 'Teacher',
  substitute: 'Teacher',
  principal: 'Principal',
  vice_principal: 'VicePrincipal',
  counselor: 'Counselor',
  nurse: 'Nurse',
}

export function suggestedSignInRole(job: string): SignInRole {
  return SUGGESTED[job as StaffRole] ?? 'Staff'
}

/** Jobs whose readiness includes classrooms. */
export function teaches(job: string): boolean {
  return job === 'teacher' || job === 'substitute'
}

/** i18n key of a job (`vice_principal` → `roles.vicePrincipal`). */
export function jobKey(job: string): string {
  return `roles.${job.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`
}

/** Every job, for pickers that list them flat (assignment dialogs). */
export const STAFF_ROLE_OPTIONS = JOB_FAMILIES.flatMap((f) => f.jobs).map((value) => ({ value, label: value }))
