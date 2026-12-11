import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import type { PersonRow } from '../../lib/people'

const KNOWN_EVENTS = new Set(['USER_INVITATION_SENT', 'USER_CREATED', 'USER_DISABLED', 'ROLE_ASSIGNED', 'ROLE_ADDED', 'ROLE_DEACTIVATED', 'ROLE_ENDED_WITH_STAFF', 'STAFF_ARCHIVED', 'STAFF_EMPLOYMENT_SCHEDULED', 'STAFF_LIFECYCLE_REPAIRED', 'ACCESS_REVOKED', 'LOGIN_REISSUED'])

/** "Kishor KC sent Prakash Adhikari a login": names from the roster, the system named as such. */
export function eventText(e: PeopleAuditEventDto, rows: readonly PersonRow[], t: (k: string, o?: Record<string, unknown>) => string): string {
  const byUser = (id?: string) => rows.find((r) => r.staff.userId === id)?.name
  const who = rows.find((r) => r.id === e.subject.staffId)?.name ?? byUser(e.subject.userId) ?? t('peopleOverview.latest.someone')
  const actor = e.actor.kind === 'system' ? t('peopleOverview.latest.system') : byUser(e.actor.userId) ?? t('peopleOverview.latest.anAdmin')
  const key = KNOWN_EVENTS.has(e.action) ? e.action : 'OTHER'
  return t(`peopleOverview.latest.event.${key}`, { actor, who })
}
