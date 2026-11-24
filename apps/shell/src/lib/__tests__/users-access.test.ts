/**
 * Users & Access model: the interim pulse-band count rule (full, capped,
 * partial), the URL filters sent as GET /users params, each account's note,
 * the school-role chips, the two invitation refusals read from the wire envelope,
 * and how POST /users is refused and when a new invite ends.
 */
import { describe, it, expect } from 'vitest'
import {
  COUNT_PARAMS,
  accountCensus,
  accountNote,
  hasFilters,
  inviteActionOf,
  inviteExpiresAt,
  inviteFailure,
  inviteRefusal,
  listParamsOf,
  roleChips,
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
    expect(census).toEqual({ kind: 'counted', counts: { people: 6, active: 2, invited: 2, expired: 1, disabled: 1 } })
  })

  it('counts an empty, complete list as zero', () => {
    expect(accountCensus([page([])])).toEqual({ kind: 'counted', counts: { people: 0, active: 0, invited: 0, expired: 0, disabled: 0 } })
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

  it('active and disabled carry no date', () => {
    expect(accountNote(person('active'))).toEqual({ key: 'active' })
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

  it('no school role: a standard user has none yet, a tenant admin reaches every school', () => {
    expect(roleChips(person('invited'))).toEqual([{ kind: 'none' }])
    expect(roleChips(person('active', { globalRole: 'TenantAdmin' }))).toEqual([{ kind: 'everySchool' }])
  })
})

describe('invitation refusals (wire envelope)', () => {
  const wire = (code: string) => ({
    message: 'Request failed with status code 409',
    response: {
      status: 409,
      data: { statusCode: 409, errorCode: 'CONFLICT', code, message: 'refused', timestamp: '2026-11-23T06:00:00.000Z', requestId: 'req-test', path: '/users/user-test/invitations' },
    },
  })

  it('maps ACCOUNT_ALREADY_ACTIVE and ACCOUNT_DISABLED from `code`', () => {
    expect(inviteRefusal(wire('ACCOUNT_ALREADY_ACTIVE'))).toBe('alreadyActive')
    expect(inviteRefusal(wire('ACCOUNT_DISABLED'))).toBe('disabled')
  })

  it('ignores errorCode and any other code', () => {
    expect(inviteRefusal(wire('VERSION_CONFLICT'))).toBeNull()
    expect(inviteRefusal({ response: { status: 409, data: { statusCode: 409, errorCode: 'ACCOUNT_DISABLED' } } })).toBeNull()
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

  it('maps EMAIL_IN_USE and both idempotency refusals from `code`', () => {
    expect(inviteFailure(wire(409, 'EMAIL_IN_USE'))).toEqual({ kind: 'emailInUse' })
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
