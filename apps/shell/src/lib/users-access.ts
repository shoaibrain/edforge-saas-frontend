/**
 * Users & Access (/settings/access): the URL state, the `GET /users` params
 * it sends, the pulse-band counts, what each account row says and how an
 * invite is refused.
 */

import type { MouseEvent } from 'react'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { normalizeServerSearch } from '@edforge/ui'
import type { AbacSchoolRole, AccountStatus } from '@aibrains/shared-types'
import type { GlobalRole } from '@edforge/types'
import type { ListUsersParams, UserListItem, UserListResponseDto, UserResponseDto } from '../services/users.service'

export const ACCOUNT_STATUSES: readonly AccountStatus[] = ['active', 'invited', 'expired', 'disabled']
export const GLOBAL_ROLES: readonly GlobalRole[] = ['TenantAdmin', 'StandardUser']

/** An invitation's temporary password stops working this many days after it was sent. */
export const INVITE_VALID_DAYS = 7
export const LIST_PAGE_LIMIT = 100
export const COUNT_PAGE_CAP = 5

// ============================================================================
// URL STATE AND SERVER PARAMS
// ============================================================================

export interface AccessSearch {
  q?: string
  account?: AccountStatus
  role?: GlobalRole
  school?: string
  view?: 'cards'
  /** The person open in the drawer. */
  person?: string
}

export function validateAccessSearch(raw: Record<string, unknown>): AccessSearch {
  const out: AccessSearch = {}
  const q = normalizeServerSearch(typeof raw.q === 'string' || typeof raw.q === 'number' ? String(raw.q) : '')
  if (q) out.q = q
  if (ACCOUNT_STATUSES.includes(raw.account as AccountStatus)) out.account = raw.account as AccountStatus
  if (GLOBAL_ROLES.includes(raw.role as GlobalRole)) out.role = raw.role as GlobalRole
  if (typeof raw.school === 'string' && raw.school !== '') out.school = raw.school
  if (raw.view === 'cards') out.view = 'cards'
  if (typeof raw.person === 'string' && raw.person !== '') out.person = raw.person
  return out
}

export const PERSON_DRAWER_ID = 'person-drawer'

/** A row or card click opens the drawer, unless it landed on one of the row's own controls. */
export function openUnlessControl(event: MouseEvent<HTMLElement>, open: () => void) {
  if ((event.target as HTMLElement).closest('button, a, input, label, [role="menu"], [role="menuitem"]')) return
  open()
}

export function hasFilters(search: AccessSearch): boolean {
  return !!(search.q || search.account || search.role || search.school)
}

/** Every filter goes to the server; with none, these are the params the counts read. */
export function listParamsOf(search: AccessSearch): Omit<ListUsersParams, 'cursor'> {
  const params: Omit<ListUsersParams, 'cursor'> = { limit: LIST_PAGE_LIMIT }
  const term = normalizeServerSearch(search.q ?? '')
  if (term) params.search = term
  if (search.account) params.accountStatus = search.account
  if (search.role) params.globalRole = search.role
  if (search.school) params.schoolId = search.school
  return params
}

export const COUNT_PARAMS = listParamsOf({})

// ============================================================================
// PULSE-BAND COUNTS
// ============================================================================

export type AccountCounts = Record<'people' | AccountStatus, number>

export type AccountCensus =
  | { kind: 'loading' }
  | { kind: 'counted'; counts: AccountCounts }
  | { kind: 'capped' }
  | { kind: 'unavailable' }

type CensusPage = Pick<UserListResponseDto, 'items' | 'hasMore' | 'partial' | 'lastEvaluatedKey'>

/**
 * The pulse-band totals until `GET /users` counts accounts itself (backend
 * ask B23). They are counted only from the unfiltered list read to its end in
 * at most `cap` pages; a list that is still paging, or longer, shows no totals.
 */
export function accountCensus(pages: readonly CensusPage[] | undefined, cap = COUNT_PAGE_CAP): AccountCensus {
  if (!pages || pages.length === 0) return { kind: 'loading' }
  const last = pages[pages.length - 1]
  if (last.hasMore || last.partial) {
    return pages.length >= cap || !last.lastEvaluatedKey ? { kind: 'capped' } : { kind: 'loading' }
  }
  if (pages.length > cap) return { kind: 'capped' }
  const counts: AccountCounts = { people: 0, active: 0, invited: 0, expired: 0, disabled: 0 }
  for (const page of pages) {
    for (const user of page.items) {
      counts.people++
      if (ACCOUNT_STATUSES.includes(user.accountStatus)) counts[user.accountStatus]++
    }
  }
  return { kind: 'counted', counts }
}

// ============================================================================
// ROWS
// ============================================================================

export function personName(user: Pick<UserListItem, 'firstName' | 'lastName' | 'email'>): string {
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
}

export type AccountNote =
  | { key: 'invited' | 'expired'; date: string }
  | { key: 'invitedUndated' | 'expiredUndated' | 'active' | 'disabled' }

/** Invited: when the invite went out. Expired: the day it lapsed, seven days after that. */
export function accountNote(user: Pick<UserListItem, 'accountStatus' | 'lastInvitedAt' | 'createdAt'>): AccountNote {
  const sentAt = Date.parse(user.lastInvitedAt ?? user.createdAt ?? '')
  const dated = Number.isFinite(sentAt)
  switch (user.accountStatus) {
    case 'invited':
      return dated ? { key: 'invited', date: new Date(sentAt).toISOString() } : { key: 'invitedUndated' }
    case 'expired':
      return dated ? { key: 'expired', date: new Date(sentAt + INVITE_VALID_DAYS * 86_400_000).toISOString() } : { key: 'expiredUndated' }
    case 'active':
      return { key: 'active' }
    default:
      return { key: 'disabled' }
  }
}

export type RoleChip = { kind: 'role'; schoolId: string; role: AbacSchoolRole } | { kind: 'everySchool' } | { kind: 'none' }

export type Translate = (key: string, values?: Record<string, unknown>) => string
export type SchoolNameOf = (schoolId: string) => string | undefined

/** `GET /users` carries live roles only. A tenant admin without one reaches every school. */
export function roleChips(user: Pick<UserListItem, 'globalRole' | 'schoolRoles'>): RoleChip[] {
  const chips: RoleChip[] = user.schoolRoles.flatMap((s) => s.roles.map((role) => ({ kind: 'role' as const, schoolId: s.schoolId, role })))
  if (chips.length > 0) return chips
  return [user.globalRole === 'TenantAdmin' ? { kind: 'everySchool' } : { kind: 'none' }]
}

/** "Scoggins · Teacher", "Every school" or "No school role yet". */
export function roleChipText(chip: RoleChip, t: Translate, schoolName: SchoolNameOf): string {
  if (chip.kind === 'everySchool') return t('usersAccess.chip.everySchool')
  if (chip.kind === 'none') return t('usersAccess.chip.noSchoolRole')
  return t('usersAccess.chip.role', {
    school: schoolName(chip.schoolId) ?? t('usersAccess.chip.otherSchool'),
    role: t(`usersAccess.schoolRole.${chip.role}`),
  })
}

export type InviteAction = 'resend' | 'sendNew'

export function inviteActionOf(status: AccountStatus): InviteAction | null {
  if (status === 'invited') return 'resend'
  if (status === 'expired') return 'sendNew'
  return null
}

export type InviteRefusal = 'alreadyActive' | 'disabled'

export function inviteRefusal(err: unknown): InviteRefusal | null {
  if (isCode(err, 'ACCOUNT_ALREADY_ACTIVE')) return 'alreadyActive'
  if (isCode(err, 'ACCOUNT_DISABLED')) return 'disabled'
  return null
}

// ============================================================================
// INVITE A PERSON
// ============================================================================

export const INVITE_FIELDS = ['email', 'firstName', 'lastName'] as const
export type InviteField = (typeof INVITE_FIELDS)[number]

export type InviteFailure = { kind: 'emailInUse' | 'keyInvalid' | 'keyReused' } | { kind: 'invalid'; fields: InviteField[] }

/** A refused `POST /users`; null for an error that only needs "try again". A 400 without a code is the validation pipe, naming fields in `errors[].path`. */
export function inviteFailure(err: unknown): InviteFailure | null {
  const { code, status, payload } = readApiError(err)
  if (code === 'EMAIL_IN_USE') return { kind: 'emailInUse' }
  if (code === 'INVALID_IDEMPOTENCY_KEY') return { kind: 'keyInvalid' }
  if (code === 'IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY') return { kind: 'keyReused' }
  if (status !== 400) return null
  const issues: unknown[] = Array.isArray(payload.errors) ? payload.errors : []
  const named = new Set(issues.map((issue) => (issue as { path?: unknown[] } | null)?.path?.[0]))
  return { kind: 'invalid', fields: INVITE_FIELDS.filter((field) => named.has(field)) }
}

/** When a new account's invite stops working: `INVITE_VALID_DAYS` after the server sent it. */
export function inviteExpiresAt(user: Pick<UserResponseDto, 'lastInvitedAt' | 'createdAt'>, now: number = Date.now()): string {
  const sentAt = Date.parse(user.lastInvitedAt ?? user.createdAt ?? '')
  return new Date((Number.isFinite(sentAt) ? sentAt : now) + INVITE_VALID_DAYS * 86_400_000).toISOString()
}
