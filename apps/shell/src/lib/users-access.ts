/**
 * Users & Access (/settings/organization/access): the URL state, the `GET /users` params
 * it sends, the pulse-band counts, what each account row says and offers,
 * and every refusal in plain words.
 */

import type { MouseEvent } from 'react'
import { readApiError } from '@edforge/api-client/errors'
import { isVersionConflict, normalizeServerSearch } from '@edforge/ui'
import { abacSchoolRoleSchema, type AbacSchoolRole, type AccountStatus } from '@aibrains/shared-types'
import type { GlobalRole } from '@edforge/types'
import type { ListUsersParams, UserListItem, UserListResponseDto, UserResponseDto } from '../services/users.service'

export const ACCOUNT_STATUSES: readonly AccountStatus[] = ['active', 'invited', 'expired', 'disabled']
export const GLOBAL_ROLES: readonly GlobalRole[] = ['TenantAdmin', 'StandardUser']
/** The order the role choices are offered in, each with its explanation (`usersAccess.globalRoleHelp`). */
export const GLOBAL_ROLE_CHOICES: readonly GlobalRole[] = ['StandardUser', 'TenantAdmin']

/** An invitation's temporary password stops working this many days after it was sent. */
export const INVITE_VALID_DAYS = 7
export const LIST_PAGE_LIMIT = 100
export const COUNT_PAGE_CAP = 5
/** `GET /users` refuses a longer `search` (userListQuerySchema). */
export const USER_SEARCH_MAX_LENGTH = 100

// ============================================================================
// URL STATE AND SERVER PARAMS
// ============================================================================

export type AccessTab = 'people' | 'roles' | 'activity'
export const ACCESS_TABS: readonly AccessTab[] = ['people', 'roles', 'activity']

export interface AccessSearch {
  tab?: AccessTab
  q?: string
  account?: AccountStatus
  role?: GlobalRole
  /** A school role held at any school (the Roles page's "Held by N" link); sent as `role`. */
  schoolRole?: AbacSchoolRole
  school?: string
  /** Cards or the list; absent is the layout's default (cards on a phone, the list otherwise; S13-13). */
  view?: 'cards' | 'list'
  /** The person open in the drawer. */
  person?: string
  /** Rows a page: 25 (absent), 50 or 100 (S8-09). */
  size?: number
}

/** The list's page sizes; `GET /users` takes a `limit` of 1 to 100. */
export const ACCESS_PAGE_SIZES = [25, 50, 100] as const
export const ACCESS_PAGE_SIZE = 25

/**
 * Every key is returned, a dropped one as undefined: the router merges the
 * raw URL params under what this returns, so a value left out would still
 * reach the page and `GET /users`. Whether `school` is one of the tenant's
 * schools is only known on the page (`knownSchool`).
 */
export function validateAccessSearch(raw: Record<string, unknown>): AccessSearch {
  const text = typeof raw.q === 'string' || typeof raw.q === 'number' ? String(raw.q) : ''
  return {
    tab: ACCESS_TABS.includes(raw.tab as AccessTab) ? (raw.tab as AccessTab) : undefined,
    q: normalizeServerSearch(text.trim().slice(0, USER_SEARCH_MAX_LENGTH)),
    account: ACCOUNT_STATUSES.includes(raw.account as AccountStatus) ? (raw.account as AccountStatus) : undefined,
    role: GLOBAL_ROLES.includes(raw.role as GlobalRole) ? (raw.role as GlobalRole) : undefined,
    schoolRole: abacSchoolRoleSchema.safeParse(raw.schoolRole).success ? (raw.schoolRole as AbacSchoolRole) : undefined,
    school: typeof raw.school === 'string' && raw.school !== '' ? raw.school : undefined,
    view: raw.view === 'cards' || raw.view === 'list' ? raw.view : undefined,
    person: typeof raw.person === 'string' && raw.person !== '' ? raw.person : undefined,
    size: (() => {
      const n = Number(raw.size)
      return n === 50 || n === 100 ? n : undefined
    })(),
  }
}

/** The school filter when it names one of the tenant's schools. */
export function knownSchool(schoolId: string | undefined, schools: readonly { id: string }[]): string | undefined {
  return schoolId && schools.some((s) => s.id === schoolId) ? schoolId : undefined
}

/**
 * A list read the server refused for its filters: a 400 from the validation
 * pipe (no domain code) or a `VALIDATION_ERROR`. It is not an outage, so the
 * page asks for the filters to be checked rather than to try again.
 */
export function isFilterRefusal(err: unknown): boolean {
  const { status, code } = readApiError(err)
  return status === 400 && (code === undefined || code === 'VALIDATION_ERROR')
}

export const PERSON_DRAWER_ID = 'person-drawer'

/** A row or card click opens the drawer, unless it landed on one of the row's own controls. */
export function openUnlessControl(event: MouseEvent<HTMLElement>, open: () => void) {
  if ((event.target as HTMLElement).closest('button, a, input, label, [role="menu"], [role="menuitem"]')) return
  open()
}

export function hasFilters(search: AccessSearch): boolean {
  return !!(search.q || search.account || search.role || search.schoolRole || search.school)
}

/** Every filter goes to the server; with none, these are the params the counts read. */
export function listParamsOf(search: AccessSearch): Omit<ListUsersParams, 'cursor'> {
  const params: Omit<ListUsersParams, 'cursor'> = { limit: LIST_PAGE_LIMIT }
  const term = normalizeServerSearch(search.q ?? '')
  if (term) params.search = term
  if (search.account) params.accountStatus = search.account
  if (search.role) params.globalRole = search.role
  if (search.schoolRole) params.role = search.schoolRole
  if (search.school) params.schoolId = search.school
  return params
}

export const COUNT_PARAMS = listParamsOf({})

/** One page of the list as the server pages it: the filters, `size` rows, from `cursor` (S8-09). */
export function pageParamsOf(search: AccessSearch, size: number, cursor: string | undefined): ListUsersParams {
  const params: ListUsersParams = { ...listParamsOf(search), limit: size }
  if (cursor) params.cursor = cursor
  return params
}

// ============================================================================
// PULSE-BAND COUNTS
// ============================================================================

import { isOnlineNow } from './presence'

export type AccountCounts = Record<'people' | AccountStatus, number>

/** Sign-ins in the last `RECENT_DAYS` days, and the newest one, from the same census pages. */
export interface RecentSignIns {
  count: number
  latest: { name: string; at: string } | null
}

export const RECENT_DAYS = 30

export type AccountCensus =
  | { kind: 'loading' }
  | {
      kind: 'counted'
      counts: AccountCounts
      recent?: RecentSignIns
      onlineNow?: number
      /** Organization admins whose account is active: 1 means that one admin's role and account are not to be changed. */
      activeAdmins?: number
    }
  | { kind: 'capped' }
  | { kind: 'unavailable' }

type CensusPage = Pick<UserListResponseDto, 'items' | 'hasMore' | 'partial' | 'lastEvaluatedKey'>

/**
 * The pulse-band totals until `GET /users` counts accounts itself (backend
 * ask B23). They are counted only from the unfiltered list read to its end in
 * at most `cap` pages; a list that is still paging, or longer, shows no totals.
 */
export function accountCensus(pages: readonly CensusPage[] | undefined, cap = COUNT_PAGE_CAP, now = Date.now()): AccountCensus {
  if (!pages || pages.length === 0) return { kind: 'loading' }
  const last = pages[pages.length - 1]
  if (last.hasMore || last.partial) {
    return pages.length >= cap || !last.lastEvaluatedKey ? { kind: 'capped' } : { kind: 'loading' }
  }
  if (pages.length > cap) return { kind: 'capped' }
  const counts: AccountCounts = { people: 0, active: 0, invited: 0, expired: 0, disabled: 0 }
  const since = now - RECENT_DAYS * 24 * 60 * 60 * 1000
  const recent: RecentSignIns = { count: 0, latest: null }
  let activeAdmins = 0
  let onlineNow = 0
  for (const page of pages) {
    for (const user of page.items) {
      counts.people++
      if (ACCOUNT_STATUSES.includes(user.accountStatus)) counts[user.accountStatus]++
      if (user.globalRole === 'TenantAdmin' && user.accountStatus === 'active') activeAdmins++
      if (isOnlineNow(user.lastSeenAt ?? user.lastLoginAt, now)) onlineNow++
      const seen = user.lastSeenAt ?? user.lastLoginAt
      const at = seen ? Date.parse(seen) : Number.NaN
      if (Number.isFinite(at) && at >= since && at <= now) {
        recent.count++
        if (!recent.latest || at > Date.parse(recent.latest.at)) recent.latest = { name: personName(user), at: seen! }
      }
    }
  }
  return { kind: 'counted', counts, recent, onlineNow, activeAdmins }
}

// ============================================================================
// ROWS
// ============================================================================

export function personName(user: Pick<UserListItem, 'firstName' | 'lastName' | 'email'>): string {
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
}

export function firstNameOf(user: Pick<UserListItem, 'firstName' | 'lastName' | 'email'>): string {
  return user.firstName || personName(user)
}

export type AccountNote =
  | { key: 'invited' | 'expired'; date: string }
  | { key: 'invitedUndated' | 'expiredUndated' | 'active' | 'neverOpened' | 'disabled' }

/** Invited: when the invite went out. Expired: the day it lapsed, seven days after that. */
export function accountNote(user: Pick<UserListItem, 'accountStatus' | 'lastInvitedAt' | 'createdAt' | 'lastLoginAt' | 'lastSeenAt'>): AccountNote {
  const sentAt = Date.parse(user.lastInvitedAt ?? user.createdAt ?? '')
  const dated = Number.isFinite(sentAt)
  switch (user.accountStatus) {
    case 'invited':
      return dated ? { key: 'invited', date: new Date(sentAt).toISOString() } : { key: 'invitedUndated' }
    case 'expired':
      return dated ? { key: 'expired', date: new Date(sentAt + INVITE_VALID_DAYS * 86_400_000).toISOString() } : { key: 'expiredUndated' }
    case 'active':
      return user.lastSeenAt || user.lastLoginAt ? { key: 'active' } : { key: 'neverOpened' }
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

/** Never signed in: no sign-in on record and the account still waits on its invite. */
export function neverSignedIn(user: Pick<UserListItem, 'accountStatus' | 'lastLoginAt'>): boolean {
  return !user.lastLoginAt && (user.accountStatus === 'invited' || user.accountStatus === 'expired')
}

export type RowAction = 'changeRole' | 'disable' | 'enable' | 'cancelInvite'

/**
 * A row's "More actions" (N3):
 * - an account still waiting on its invite (invited, expired): Change role and
 *   Cancel invitation (the server's delete, allowed only before a first sign-in);
 * - an active account: Change role and Disable;
 * - a disabled account: Enable (the server keeps its role as it is).
 * Nobody changes, disables or cancels their own account, and the last active
 * organization admin's role and account stay as they are (rule: the server
 * refuses LAST_TENANT_ADMIN; turning them off says so before the click).
 */
export function rowActionsOf(
  user: Pick<UserListItem, 'accountStatus' | 'lastLoginAt'>,
  isSelf: boolean,
  isLastAdmin = false,
): { action: RowAction; disabled: boolean }[] {
  if (user.accountStatus === 'disabled') {
    return [
      { action: 'changeRole', disabled: true },
      { action: 'enable', disabled: false },
    ]
  }
  const locked = isSelf || isLastAdmin
  if (neverSignedIn(user)) {
    return [
      { action: 'changeRole', disabled: locked },
      { action: 'cancelInvite', disabled: isSelf },
    ]
  }
  return [
    { action: 'changeRole', disabled: locked },
    { action: 'disable', disabled: locked },
  ]
}

/**
 * The one active organization admin left, when the census could count them.
 * Defensive: today only an active admin opens this page, so that admin is
 * usually the viewer (already "self"); the server's LAST_TENANT_ADMIN refusal
 * is the real guard, shown in words.
 */
export function isLastActiveAdmin(user: Pick<UserListItem, 'globalRole' | 'accountStatus'>, census: AccountCensus): boolean {
  return census.kind === 'counted' && census.activeAdmins === 1 && user.globalRole === 'TenantAdmin' && user.accountStatus === 'active'
}

// ============================================================================
// REFUSALS
// ============================================================================

/** Red: blocked. Gold: fix something first. Blue: their details were reloaded. */
export type RefusalTone = 'danger' | 'warning' | 'info'

export interface Refusal {
  code: string
  text: string
  tone: RefusalTone
}

const DELEGATION_REASONS = ['SELF_MUTATION', 'TARGET_NOT_JUNIOR', 'ASSIGNER_NOT_ACTIVE', 'REACTIVATION_ADMIN_ONLY', 'OVERRIDES_ADMIN_ONLY']

const REFUSALS: Record<string, { key: string; tone: RefusalTone }> = {
  LAST_TENANT_ADMIN: { key: 'lastTenantAdmin', tone: 'danger' },
  SELF_DEACTIVATION_FORBIDDEN: { key: 'self', tone: 'danger' },
  EMAIL_IN_USE: { key: 'emailInUse', tone: 'danger' },
  ACCOUNT_ALREADY_ACTIVE: { key: 'alreadyActive', tone: 'warning' },
  ACCOUNT_DISABLED: { key: 'disabled', tone: 'warning' },
}

/**
 * Any Users & Access write the server refused, in the same words wherever it
 * shows; null for an error to show as is. `name` is the person's first name.
 * A stale read (`VERSION_CONFLICT`) is the caller's cue to reload them.
 */
export function accessRefusal(err: unknown, t: Translate, name = ''): Refusal | null {
  const { code, payload } = readApiError(err)
  if (code && REFUSALS[code]) return { code, text: t(`usersAccess.refusal.${REFUSALS[code].key}`, { name }), tone: REFUSALS[code].tone }
  if (code === 'EMAIL_NOT_DELIVERABLE') {
    // 400: creating a login for a placeholder address. 409: an existing login's address is a placeholder; Change login email fixes it.
    const key = readApiError(err).status === 409 ? 'notDeliverableLogin' : 'notDeliverable'
    return { code, text: t(`usersAccess.refusal.${key}`, { name }), tone: 'warning' }
  }
  if (code === 'DELEGATION_DENIED') {
    const reason = typeof payload.reason === 'string' && DELEGATION_REASONS.includes(payload.reason) ? payload.reason : 'other'
    return { code, text: t(`usersAccess.refusal.delegation.${reason}`), tone: 'warning' }
  }
  if (isVersionConflict(err)) return { code: code ?? 'VERSION_CONFLICT', text: t('usersAccess.refusal.versionConflict'), tone: 'info' }
  return null
}

// ============================================================================
// BULK ACTIONS
// ============================================================================

export type BulkSkip = 'self' | 'disabled' | 'sameRole'

/**
 * Who a bulk change applies to. Nobody changes their own account; a disabled
 * account is neither disabled again nor given a role; a role change skips
 * those who already hold it.
 */
export function bulkEligible<T extends Pick<UserListItem, 'userId' | 'accountStatus' | 'globalRole'>>(
  users: readonly T[],
  currentUserId: string,
  target: GlobalRole | 'disable',
): { eligible: T[]; skipped: { user: T; reason: BulkSkip }[] } {
  const eligible: T[] = []
  const skipped: { user: T; reason: BulkSkip }[] = []
  for (const user of users) {
    const reason: BulkSkip | null =
      user.userId === currentUserId ? 'self' : user.accountStatus === 'disabled' ? 'disabled' : user.globalRole === target ? 'sameRole' : null
    if (reason) skipped.push({ user, reason })
    else eligible.push(user)
  }
  return { eligible, skipped }
}

// ============================================================================
// INVITE A PERSON
// ============================================================================

export const INVITE_FIELDS = ['email', 'firstName', 'lastName'] as const
export type InviteField = (typeof INVITE_FIELDS)[number]

export type InviteFailure = { kind: 'keyInvalid' | 'keyReused' } | { kind: 'invalid'; fields: InviteField[] }

/**
 * A refused `POST /users` beyond `accessRefusal` (which covers `EMAIL_IN_USE`);
 * null for an error that only needs "try again". A 400 without a code is the
 * validation pipe, naming fields in `errors[].path`.
 */
export function inviteFailure(err: unknown): InviteFailure | null {
  const { code, status, payload } = readApiError(err)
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
