/**
 * The phone staff row's one exception (S3-15): a lead sees "No sign-in" for
 * every login that can't sign in, login off included, the same rule the
 * Staff list chip and the People badge count.
 */
import { describe, expect, it } from 'vitest'
import type { PersonRow } from '../../../lib/people'
import { rowBadge } from '../badges'

const row = (login: PersonRow['login'], over: Partial<PersonRow> = {}) => ({ login, isNew: false, today: { kind: 'working' }, ...over }) as unknown as PersonRow

describe('rowBadge', () => {
  it('shows No sign-in to a lead for no login, invited and login off', () => {
    for (const login of ['none', 'invited', 'disabled'] as const) expect(rowBadge(row(login), true)).toEqual({ tone: 'warning', key: 'staffList.phone.noSignIn' })
  })

  it('shows nothing for an active or unknown login, or to someone who is not a lead', () => {
    expect(rowBadge(row('active'), true)).toBeUndefined()
    expect(rowBadge(row('unknown'), true)).toBeUndefined()
    expect(rowBadge(row('disabled'), false)).toBeUndefined()
  })

  it('a day state comes first', () => {
    expect(rowBadge(row('disabled', { today: { kind: 'suspended' } as never }), true)).toEqual({ tone: 'danger', key: 'chips.suspended' })
  })
})
