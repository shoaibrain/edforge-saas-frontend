import { describe, expect, it } from 'vitest'
import { sheetFilterKeys, sheetProblems } from '@edforge/ui'
import type { UserListItem } from '@/services/users.service'
import { accessSheet } from '../access-spec'

const t = (key: string) => key
const ctx = { t, language: 'en', schoolName: () => undefined, schools: [{ id: 'school-hill', name: 'Hillside School' }], invite: () => null, bulk: [] }

describe('the people and access table sheet (FS-13, DT-6)', () => {
  it('is sound: the person leads, then School roles, Account and Last seen', () => {
    const sheet = accessSheet(ctx)
    expect(sheetProblems(sheet)).toEqual([])
    expect([sheet.lead, ...sheet.columns].map((c) => c.id)).toEqual(['person', 'schoolRoles', 'account', 'lastSeen'])
    expect(sheet.columns.filter((c) => c.besideHidden).map((c) => c.id)).toEqual(['schoolRoles', 'lastSeen'])
  })

  it('keeps the account status as presets and the rest as dropdowns, each under its address key', () => {
    expect(sheetFilterKeys(accessSheet(ctx))).toEqual(['account', 'role', 'school'])
    expect(sheetFilterKeys(accessSheet({ ...ctx, schoolRoleOn: true }))).toEqual(['account', 'role', 'school', 'schoolRole'])
  })

  it('offers its one inline action only on rows still waiting to sign in', () => {
    const sheet = accessSheet({ ...ctx, invite: () => 'invite' })
    const row = (accountStatus: string) => ({ accountStatus }) as UserListItem
    expect(['active', 'invited', 'expired', 'disabled'].map((s) => sheet.action!.cell(row(s)))).toEqual([null, 'invite', 'invite', null])
  })

  it('puts the sign-in email on a phone row only when another account has the same name', () => {
    const row = { firstName: 'Asha', lastName: 'Admin', email: 'asha@example.edu', accountStatus: 'disabled' } as UserListItem
    const sub = (namesakes: Set<string>) => accessSheet({ ...ctx, namesakes }).phone.sub!(row)
    expect(sub(new Set())).toBe('usersAccess.account.disabled')
    expect(sub(new Set(['Asha Admin']))).toBe('usersAccess.account.disabled · asha@\u200Bexample.edu')
  })
})
