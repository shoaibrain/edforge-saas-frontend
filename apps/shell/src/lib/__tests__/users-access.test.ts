/**
 * Users & Access model: the interim pulse-band count rule (full, capped,
 * partial), the URL filters sent as GET /users params, each account's note
 * and row actions, the school-role chips, every refusal read from the wire
 * envelope, who a bulk change applies to, and how POST /users is refused and
 * when a new invite ends.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import {
  COUNT_PARAMS,
  USER_SEARCH_MAX_LENGTH,
  accessRefusal,
  accountCensus,
  accountNote,
  bulkEligible,
  hasFilters,
  inviteActionOf,
  inviteExpiresAt,
  inviteFailure,
  isFilterRefusal,
  knownSchool,
  listParamsOf,
  neverSignedIn,
  roleChips,
  rowActionsOf,
  validateAccessSearch,
} from '../users-access'
import type { UserListItem } from '../../services/users.service'
import type { AccountStatus } from '@aibrains/shared-types'

function person(status: AccountStatus, extra: Partial<UserListItem> = {}): UserListItem {
  return {
    userId: `user-${status}`,
    email: `${status}@school.example`,
    firstName: 'Test',
    lastName: status,
    globalRole: 'StandardUser',
    status: 'pending',
    accountStatus: status,
    schoolRoles: [],
    createdAt: '2026-11-01T06:00:00.000Z',
    updatedAt: '2026-11-01T06:00:00.000Z',
    ...extra,
  }
}

const page = (items: UserListItem[], more?: { partial?: boolean; key?: string }) => ({
  items,
  hasMore: !!more && !more.partial,
  ...(more?.partial ? { partial: true } : {}),
  ...(more ? { lastEvaluatedKey: more.key ?? 'next-page' } : {}),
})

describe('accountCensus (interim count rule, until the server counts)', () => {
  it('counts every account once the list is read to its end within the cap', () => {
    const census = accountCensus([
      page([person('active'), person('invited'), person('invited')], {}),
      page([person('expired'), person('disabled'), person('active')]),
    ])
    expect(census).toMatchObject({ kind: 'counted', counts: { people: 6, active: 2, invited: 2, expired: 1, disabled: 1 } })
  })

  it('counts an empty, complete list as zero', () => {
    expect(accountCensus([page([])])).toMatchObject({ kind: 'counted', counts: { people: 0, active: 0, invited: 0, expired: 0, disabled: 0 } })
  })

  it('counts sign-ins in the last 30 days with the newest, and the active organization admins', () => {
    const now = Date.parse('2026-11-27T12:00:00.000Z')
    const census = accountCensus(
      [
        page([
          person('active', { userId: 'a', firstName: 'Asha', lastName: 'Karki', globalRole: 'TenantAdmin', lastLoginAt: '2026-11-27T09:08:00.000Z' }),
          person('active', { userId: 'b', firstName: 'Ramesh', lastName: 'Thapa', lastLoginAt: '2026-11-20T09:00:00.000Z' }),
          person('active', { userId: 'c', lastLoginAt: '2026-09-01T09:00:00.000Z' }),
          person('disabled', { userId: 'd', globalRole: 'TenantAdmin' }),
        ]),
      ],
      undefined,
      now,
    )
    expect(census).toMatchObject({ recent: { count: 2, latest: { name: 'Asha Karki', at: '2026-11-27T09:08:00.000Z' } }, activeAdmins: 1 })
  })

  it('shows no totals while the list is still paging under the cap', () => {
    expect(accountCensus(undefined)).toEqual({ kind: 'loading' })
    expect(accountCensus([page([person('active')], {})])).toEqual({ kind: 'loading' })
  })

  it('never counts a partial page as the end of the list', () => {
    expect(accountCensus([page([person('active')], { partial: true })])).toEqual({ kind: 'loading' })
    const fivePartial = Array.from({ length: 5 }, () => page([person('active')], { partial: true }))
    expect(accountCensus(fivePartial)).toEqual({ kind: 'capped' })
  })

  it('is capped when five pages still leave more on the server', () => {
    const five = Array.from({ length: 5 }, () => page([person('active')], {}))
    expect(accountCensus(five)).toEqual({ kind: 'capped' })
  })

  it('is capped when more than five pages were needed, even once complete', () => {
    const six = [...Array.from({ length: 5 }, () => page([person('active')], {})), page([person('invited')])]
    expect(accountCensus(six)).toEqual({ kind: 'capped' })
  })

  it('is capped when the server says there is more but gives no cursor to read it', () => {
    expect(accountCensus([{ items: [person('active')], hasMore: true }])).toEqual({ kind: 'capped' })
  })
})

describe('filters → GET /users params', () => {
  it('sends every filter to the server, 100 to a page', () => {
    expect(listParamsOf({ q: 'asha', account: 'expired', role: 'StandardUser', school: 'school-hill', view: 'cards' })).toEqual({
      limit: 100,
      search: 'asha',
      accountStatus: 'expired',
      globalRole: 'StandardUser',
      schoolId: 'school-hill',
    })
  })

  it('reads the same params as the counts when nothing is filtered', () => {
    expect(listParamsOf({ view: 'cards' })).toEqual(COUNT_PARAMS)
    expect(COUNT_PARAMS).toEqual({ limit: 100 })
  })

  it('drops a search shorter than two characters', () => {
    expect(listParamsOf({ q: 'a' })).toEqual({ limit: 100 })
  })

  it('keeps only valid values from the URL', () => {
    expect(validateAccessSearch({ q: '  asha ', account: 'pending', role: 'TenantUser', school: '', view: 'grid' })).toEqual({ q: 'asha' })
    expect(validateAccessSearch({ account: 'invited', role: 'TenantAdmin', school: 'school-hill', view: 'cards' })).toEqual({
      account: 'invited',
      role: 'TenantAdmin',
      school: 'school-hill',
      view: 'cards',
    })
    expect(validateAccessSearch({ person: 'user-a' })).toEqual({ person: 'user-a' })
    expect(validateAccessSearch({ person: '' })).toEqual({})
    expect(hasFilters({ view: 'cards' })).toBe(false)
    expect(hasFilters({ person: 'user-a' })).toBe(false)
    expect(hasFilters({ school: 'school-hill' })).toBe(true)
  })

  it('sends a school role from the URL as role (the Roles page "Held by" link)', () => {
    const search = validateAccessSearch({ schoolRole: 'Teacher' })
    expect(search.schoolRole).toBe('Teacher')
    expect(listParamsOf(search)).toEqual({ limit: 100, role: 'Teacher' })
  })

  it('sets every dropped value to undefined, so the raw URL value cannot reach GET /users', () => {
    expect(validateAccessSearch({ account: 'bogus', role: 'Owner', schoolRole: 'Owner', view: 'grid', school: 7, q: 'a' })).toStrictEqual({
      tab: undefined,
      q: undefined,
      account: undefined,
      role: undefined,
      schoolRole: undefined,
      school: undefined,
      view: undefined,
      person: undefined,
      size: undefined,
    })
  })

  it('cuts a long search to the 100 characters GET /users accepts', () => {
    const q = validateAccessSearch({ q: `  ${'a'.repeat(300)}` }).q
    expect(q).toBe('a'.repeat(USER_SEARCH_MAX_LENGTH))
    expect(USER_SEARCH_MAX_LENGTH).toBe(100)
  })

  it("keeps a school filter only when it is one of the tenant's schools", () => {
    const schools = [{ id: 'school-hill' }]
    expect(knownSchool('school-hill', schools)).toBe('school-hill')
    expect(knownSchool('school-gone', schools)).toBeUndefined()
    expect(knownSchool(undefined, schools)).toBeUndefined()
  })

  it('tells a refused filter from an outage', () => {
    const refused = (status: number, code?: string) =>
      Object.assign(new Error('refused'), {
        response: { status, data: { statusCode: status, errorCode: 'BAD_REQUEST', ...(code && { code }), message: 'Validation failed', errors: [{ path: ['search'], message: 'too long', code: 'too_big' }] } },
      })
    expect(isFilterRefusal(refused(400))).toBe(true)
    expect(isFilterRefusal(refused(400, 'VALIDATION_ERROR'))).toBe(true)
    expect(isFilterRefusal(refused(400, 'INVALID_CURSOR'))).toBe(false)
    expect(isFilterRefusal(refused(500))).toBe(false)
    expect(isFilterRefusal(new Error('Network Error'))).toBe(false)
  })
})

describe('account badge note', () => {
  it('invited: when the invite was sent', () => {
    expect(accountNote(person('invited', { lastInvitedAt: '2026-11-23T06:00:00.000Z' }))).toEqual({ key: 'invited', date: '2026-11-23T06:00:00.000Z' })
  })

  it('invited without a resend: when the account was made', () => {
    expect(accountNote(person('invited'))).toEqual({ key: 'invited', date: '2026-11-01T06:00:00.000Z' })
  })

  it('expired: the day the invite lapsed, seven days after it was sent', () => {
    expect(accountNote(person('expired', { lastInvitedAt: '2026-11-10T06:00:00.000Z' }))).toEqual({ key: 'expired', date: '2026-11-17T06:00:00.000Z' })
  })

  it('active and disabled carry no date, and active without sign-in/presence says neverOpened', () => {
    expect(accountNote(person('active'))).toEqual({ key: 'neverOpened' })
    expect(accountNote(person('active', { lastLoginAt: '2026-11-20T06:00:00.000Z' }))).toEqual({ key: 'active' })
    expect(accountNote(person('disabled'))).toEqual({ key: 'disabled' })
  })

  it('offers Resend on invited rows and New invite on expired rows only', () => {
    expect(inviteActionOf('invited')).toBe('resend')
    expect(inviteActionOf('expired')).toBe('sendNew')
    expect(inviteActionOf('active')).toBeNull()
    expect(inviteActionOf('disabled')).toBeNull()
  })
})

describe('school-role chips', () => {
  it('one chip per role per school', () => {
    const chips = roleChips(person('active', { schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher', 'Accountant'] }] }))
    expect(chips).toEqual([
      { kind: 'role', schoolId: 'school-hill', role: 'Teacher' },
      { kind: 'role', schoolId: 'school-hill', role: 'Accountant' },
    ])
  })

  it('no school role: a standard user has none yet, an organization admin reaches every school', () => {
    expect(roleChips(person('invited'))).toEqual([{ kind: 'none' }])
    expect(roleChips(person('active', { globalRole: 'TenantAdmin' }))).toEqual([{ kind: 'everySchool' }])
  })
})

describe('row actions', () => {
  const actions = (status: AccountStatus, extra: Partial<UserListItem> = {}, isSelf = false) =>
    rowActionsOf(person(status, extra), isSelf).map((a) => (a.disabled ? `${a.action} (off)` : a.action))

  it('an active account: Change role and Disable, never Delete', () => {
    expect(actions('active', { lastLoginAt: '2026-11-20T06:00:00.000Z' })).toEqual(['changeRole', 'disable'])
  })

  it('an account that never signed in, invited or expired: Cancel invitation instead of Disable (N3)', () => {
    expect(actions('invited')).toEqual(['changeRole', 'cancelInvite'])
    expect(actions('expired')).toEqual(['changeRole', 'cancelInvite'])
  })

  it('the last active organization admin: nothing to change or disable', () => {
    const admin = person('active', { globalRole: 'TenantAdmin', lastLoginAt: '2026-11-20T06:00:00.000Z' })
    expect(rowActionsOf(admin, false, true).map((a) => (a.disabled ? `${a.action} (off)` : a.action))).toEqual(['changeRole (off)', 'disable (off)'])
  })

  it('a disabled account: Enable, and its role stays as it is', () => {
    expect(actions('disabled')).toEqual(['changeRole (off)', 'enable'])
  })

  it('your own account: nothing to change or disable', () => {
    expect(actions('active', { lastLoginAt: '2026-11-20T06:00:00.000Z' }, true)).toEqual(['changeRole (off)', 'disable (off)'])
  })

  it('never signed in means no sign-in on record and still waiting on the invite', () => {
    expect(neverSignedIn(person('invited'))).toBe(true)
    expect(neverSignedIn(person('expired'))).toBe(true)
    expect(neverSignedIn(person('invited', { lastLoginAt: '2026-11-20T06:00:00.000Z' }))).toBe(false)
    expect(neverSignedIn(person('active'))).toBe(false)
    expect(neverSignedIn(person('disabled'))).toBe(false)
  })
})

describe('refusals in plain words (wire envelope)', () => {
  const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
  const wire = (status: number, code: string, extra: Record<string, unknown> = {}) => ({
    message: `Request failed with status code ${status}`,
    response: {
      status,
      data: { statusCode: status, errorCode: status === 403 ? 'FORBIDDEN' : 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/users/user-test', ...extra },
    },
  })

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('names the person where the words need them, with the tone of each', () => {
    const cases: [string, number, string, string][] = [
      ['LAST_TENANT_ADMIN', 409, 'danger', 'Kiran is the only organization admin who can sign in. Make someone else an organization admin first.'],
      ['SELF_DEACTIVATION_FORBIDDEN', 409, 'danger', "You can't disable or demote your own account. Ask another organization admin to do it."],
      ['EMAIL_IN_USE', 409, 'danger', 'This email already has an account. Find the person in the list instead.'],
      ['ACCOUNT_ALREADY_ACTIVE', 409, 'warning', 'Kiran has already signed in, so there is no invite to resend.'],
      ['ACCOUNT_DISABLED', 409, 'warning', "Kiran's account is disabled. Enable it before sending a new invite."],
      ['DELEGATION_DENIED', 403, 'warning', 'A principal can give only junior roles, and only at their own school.'],
      ['VERSION_CONFLICT', 409, 'info', 'Someone changed this person a moment ago. We reloaded their details; check and try again.'],
    ]
    for (const [code, status, tone, text] of cases) {
      expect(accessRefusal(wire(status, code), t, 'Kiran')).toEqual({ code, tone, text })
    }
  })

  it('tells a placeholder address on create (400) from a placeholder login on resend (409)', () => {
    expect(accessRefusal(wire(400, 'EMAIL_NOT_DELIVERABLE'), t, 'Kiran')).toEqual({
      code: 'EMAIL_NOT_DELIVERABLE',
      tone: 'warning',
      text: "This address can't receive mail. Enter the person's real email address.",
    })
    expect(accessRefusal(wire(409, 'EMAIL_NOT_DELIVERABLE', { use: 'PATCH /staff/:staffId/account' }), t, 'Kiran')).toEqual({
      code: 'EMAIL_NOT_DELIVERABLE',
      tone: 'warning',
      text: "Kiran's login email is a placeholder, so no invite can reach them. Change it from People › Staff › their profile › Access.",
    })
  })

  it('says why a delegation was refused when the server gives a known reason', () => {
    expect(accessRefusal(wire(403, 'DELEGATION_DENIED', { reason: 'TARGET_NOT_JUNIOR' }), t)?.text).toBe(
      'They hold a role at or above yours at this school, so only an organization admin can change it.',
    )
    expect(accessRefusal(wire(403, 'DELEGATION_DENIED', { reason: 'SOMETHING_NEW' }), t)?.text).toBe('A principal can give only junior roles, and only at their own school.')
  })

  it('reads `code`, never errorCode, and leaves anything else to show as is', () => {
    expect(accessRefusal({ response: { status: 409, data: { statusCode: 409, errorCode: 'LAST_TENANT_ADMIN' } } }, t)).toBeNull()
    expect(accessRefusal(wire(400, 'TEMPORARY_PASSWORD_NOT_ALLOWED'), t)).toBeNull()
    expect(accessRefusal(new Error('Network Error'), t)).toBeNull()
  })
})

describe('who a bulk change applies to', () => {
  const me = person('active', { userId: 'user-me' })
  const off = person('disabled')
  const admin = person('invited', { globalRole: 'TenantAdmin' })
  const standard = person('expired')
  const reasons = (r: ReturnType<typeof bulkEligible>) => r.skipped.map((s) => `${s.user.userId}:${s.reason}`)

  it('a role change leaves out you, disabled accounts and whoever already holds the role', () => {
    const r = bulkEligible([me, off, admin, standard], 'user-me', 'TenantAdmin')
    expect(r.eligible.map((u) => u.userId)).toEqual(['user-expired'])
    expect(reasons(r)).toEqual(['user-me:self', 'user-disabled:disabled', 'user-invited:sameRole'])
  })

  it('disabling leaves out you and accounts already disabled', () => {
    const r = bulkEligible([me, off, admin, standard], 'user-me', 'disable')
    expect(r.eligible.map((u) => u.userId)).toEqual(['user-invited', 'user-expired'])
    expect(reasons(r)).toEqual(['user-me:self', 'user-disabled:disabled'])
  })
})

describe('invite a person: POST /users refusals (wire envelope)', () => {
  const wire = (status: number, code: string | undefined, extra: Record<string, unknown> = {}) => ({
    message: `Request failed with status code ${status}`,
    response: {
      status,
      data: { statusCode: status, errorCode: status === 400 ? 'BAD_REQUEST' : 'CONFLICT', ...(code && { code }), message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/users', ...extra },
    },
  })

  it('maps both idempotency refusals from `code`', () => {
    expect(inviteFailure(wire(400, 'INVALID_IDEMPOTENCY_KEY'))).toEqual({ kind: 'keyInvalid' })
    expect(inviteFailure(wire(409, 'IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY'))).toEqual({ kind: 'keyReused' })
  })

  it('names the fields a validation refusal points at, and only those it knows', () => {
    const errors = [
      { path: ['email'], message: 'Invalid email', code: 'invalid_string' },
      { path: ['middleName'], message: 'Too long', code: 'too_big' },
    ]
    expect(inviteFailure(wire(400, undefined, { errors }))).toEqual({ kind: 'invalid', fields: ['email'] })
    expect(inviteFailure(wire(400, 'TEMPORARY_PASSWORD_NOT_ALLOWED'))).toEqual({ kind: 'invalid', fields: [] })
  })

  it('leaves a server failure or a lost answer to "try again"', () => {
    expect(inviteFailure(wire(500, undefined))).toBeNull()
    expect(inviteFailure(new Error('Network Error'))).toBeNull()
  })
})

describe('when a new invite ends', () => {
  it('is seven days after the server sent it', () => {
    expect(inviteExpiresAt({ lastInvitedAt: '2026-11-24T06:00:00.000Z', createdAt: '2026-11-01T06:00:00.000Z' })).toBe('2026-12-01T06:00:00.000Z')
    expect(inviteExpiresAt({ createdAt: '2026-11-24T06:00:00.000Z' })).toBe('2026-12-01T06:00:00.000Z')
  })

  it('counts from now when the account carries no date', () => {
    expect(inviteExpiresAt({ createdAt: '' }, Date.parse('2026-11-24T06:00:00.000Z'))).toBe('2026-12-01T06:00:00.000Z')
  })
})
