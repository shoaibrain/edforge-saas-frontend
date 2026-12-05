/**
 * The readable diff shared by the audit viewers: which fields changed, their
 * labels, and values in words (never raw JSON or internal ids).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { auditFromServer, changesBetween, fieldLabel, formatAuditValue, fromChangeList, humanize, isIdentifier } from '../audit-changes'

const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
const ctx = { t, language: 'en' }
const value = (field: string, v: unknown) => formatAuditValue(field, v, ctx)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
})
afterEach(() => resetSchoolContext())

describe('changesBetween', () => {
  it('keeps only the fields that differ, in field order', () => {
    expect(
      changesBetween(
        { role: 'Teacher', roles: ['Teacher'], isActive: true },
        { role: 'Teacher', roles: ['Teacher', 'Principal'], isActive: false },
      ),
    ).toEqual([
      { field: 'isActive', before: true, after: false },
      { field: 'roles', before: ['Teacher'], after: ['Teacher', 'Principal'] },
    ])
  })

  it('treats every field as new when there is no before, and nothing as changed with no snapshots', () => {
    expect(changesBetween(undefined, { role: 'Teacher' })).toEqual([{ field: 'role', before: undefined, after: 'Teacher' }])
    expect(changesBetween()).toEqual([])
  })

  it('reads a server change list', () => {
    expect(fromChangeList([{ field: 'name', oldValue: 'Old', newValue: 'New' }])).toEqual([{ field: 'name', before: 'Old', after: 'New' }])
    expect(fromChangeList(undefined)).toEqual([])
  })
})

describe('labels and values', () => {
  it('labels known fields and spells out unknown ones', () => {
    expect(fieldLabel('expiresAt', t)).toBe('Ends')
    expect(fieldLabel('employmentStatus', t)).toBe('Employment status')
    expect(fieldLabel('periodsPerWeek', t)).toBe('Periods per week')
    expect(humanize('STUDENT_TRANSFERRED_OUT')).toBe('Student transferred out')
  })

  it('names roles, global roles, statuses and yes/no in words', () => {
    expect(value('roles', ['Teacher', 'VicePrincipal'])).toBe('Teacher, Vice principal')
    expect(value('globalRole', 'TenantAdmin')).toBe('Organization admin')
    expect(value('employmentStatus', 'on_leave')).toBe('On leave')
    expect(value('status', 'some_new_state')).toBe('Some new state')
    expect(value('isActive', false)).toBe('No')
    expect(value('expiresAt', null)).toBe('none')
  })

  it('shows dates in the school calendar', () => {
    expect(value('effectiveDate', '2026-12-01')).toBe('15 Mangsir 2083')
    expect(value('archivedAt', '2026-11-24T06:00:00.000Z')).toBe('8 Mangsir 2083')
  })

  it('writes nested records as label and value pairs, leaving internal ids out', () => {
    const grants = [{ role: 'Teacher', source: 'staff', sourceId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' }]
    const text = value('grants', grants)
    expect(text).toBe('Role: Teacher · From: Staff record')
    expect(text).not.toMatch(/[{}"]|3f2504e0/)
    expect(isIdentifier('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true)
    expect(value('departmentId', '3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe('a linked record')
  })

  it('keeps free text as it is', () => {
    expect(value('name', 'Hillside School')).toBe('Hillside School')
    expect(value('sessionsRevoked', 3)).toBe('3')
  })
})

describe('server values', () => {
  it("applies fromServer's global-role rule to a snapshot without adding a field", () => {
    expect(auditFromServer({ globalRole: 'TenantUser', status: 'active' })).toEqual({ globalRole: 'StandardUser', status: 'active' })
    expect(auditFromServer({ globalRole: 'TenantAdmin' })).toEqual({ globalRole: 'TenantAdmin' })
    expect(auditFromServer({ status: 'active' })).toEqual({ status: 'active' })
    expect(auditFromServer(undefined)).toBeUndefined()
  })

  it('never shows a server role name', () => {
    expect(value('globalRole', 'TenantUser')).toBe('Standard user')
    expect(value('globalRole', 'StandardUser')).toBe('Standard user')
    expect(value('kind', 'TenantAdmin')).toBe('Organization admin')
  })

  it('maps capitalised server values to words', () => {
    expect(value('status', 'ACTIVE')).toBe('Active')
    expect(value('status', 'Active')).toBe('Active')
    expect(value('employmentStatus', 'ON_LEAVE')).toBe('On leave')
    expect(value('employmentStatus', 'OnLeave')).toBe('On leave')
    expect(value('status', 'NOT_YET_KNOWN')).toBe('Not yet known')
  })

  it('leaves names, letter grades and typed text as they were written', () => {
    expect(value('firstName', 'Admin')).toBe('Admin')
    expect(value('lastName', 'KC')).toBe('KC')
    expect(value('letterGradeEarned', 'A')).toBe('A')
    expect(value('letterGradeEarned', 'AB')).toBe('AB')
    expect(value('code', 'SCI')).toBe('SCI')
  })

  it('writes capitalised values in Nepali when the language is Nepali', async () => {
    await i18n.changeLanguage('ne')
    try {
      expect(formatAuditValue('status', 'INACTIVE', { t, language: 'ne' })).toBe(i18n.t('settings:audit.enum.inactive'))
      expect(formatAuditValue('globalRole', 'TenantUser', { t, language: 'ne' })).toBe('सामान्य प्रयोगकर्ता')
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})

describe('capitalised values without a word on record', () => {
  it('leaves codes, acronyms and names as written', () => {
    expect(value('shortName', 'KVS')).toBe('KVS')
    expect(value('currency', 'NPR')).toBe('NPR')
    expect(value('room', 'LAB2')).toBe('LAB2')
    expect(value('guardianName', 'McKenzie')).toBe('McKenzie')
  })
})
