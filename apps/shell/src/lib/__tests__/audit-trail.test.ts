/**
 * Activity's URL filters, the school-day range sent to the server, and the
 * school-day groups and headings the entries sit under.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { auditSince, dayHeading, dayRangeInstants, groupByDay, mergeAuditEntries, personFilter, schoolDayStart, validateAuditSearch } from '../audit-trail'
import { schoolsWithRole } from '../school-roles'

describe('validateAuditSearch', () => {
  it('keeps known values and drops the rest', () => {
    expect(validateAuditSearch({ tab: 'academics', area: 'classes', school: 'school-hill', person: 'user:user-a', when: 'week' })).toEqual({
      tab: 'academics',
      area: 'classes',
      school: 'school-hill',
      person: 'user:user-a',
      when: 'week',
    })
    expect(validateAuditSearch({ tab: 'people', area: 'all', school: '', person: 'someone', when: 'year' })).toStrictEqual({
      tab: undefined,
      area: undefined,
      school: undefined,
      person: undefined,
      when: undefined,
    })
  })
})

describe('auditSince', () => {
  it('counts back school days from today, and reads everything without a choice', () => {
    expect(auditSince('today', '2026-11-24')).toBe('2026-11-24')
    expect(auditSince('week', '2026-11-24')).toBe('2026-11-18')
    expect(auditSince('month', '2026-11-24')).toBe('2026-10-26')
    expect(auditSince(undefined, '2026-11-24')).toBeUndefined()
  })
})

describe('mergeAuditEntries', () => {
  it('merges entries from multiple sources newest first', () => {
    const merged = mergeAuditEntries(
      [{ id: 'p1', at: '2026-11-24T05:00:00.000Z' }],
      [{ id: 'a1', at: '2026-11-24T07:00:00.000Z' }],
      [{ id: 'f1', at: '2026-11-24T06:00:00.000Z' }],
    )
    expect(merged.map((e) => e.id)).toEqual(['a1', 'f1', 'p1'])
  })
})

describe('personFilter', () => {
  it('turns the person into the matching query field', () => {
    expect(personFilter('user:user-a')).toEqual({ userId: 'user-a' })
    expect(personFilter('staff:staff-a')).toEqual({ staffId: 'staff-a' })
    expect(personFilter('student:student-a')).toEqual({ studentId: 'student-a' })
    expect(personFilter(undefined)).toEqual({})
  })
})

describe('school day range', () => {
  it('starts a school day at midnight in the school zone', () => {
    expect(schoolDayStart('2026-11-01', 'Asia/Kathmandu').toISOString()).toBe('2026-10-31T18:15:00.000Z')
    expect(schoolDayStart('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z')
    expect(schoolDayStart('2026-11-01').toISOString()).toBe('2026-11-01T00:00:00.000Z')
  })

  it('includes the whole last day', () => {
    expect(dayRangeInstants({ from: '2026-11-01', to: '2026-11-24' }, 'Asia/Kathmandu')).toEqual({
      from: '2026-10-31T18:15:00.000Z',
      to: '2026-11-24T18:14:59.999Z',
    })
    expect(dayRangeInstants({}, 'Asia/Kathmandu')).toEqual({})
  })
})

describe('schoolsWithRole', () => {
  it('reads the primary role and every other role held at a school', () => {
    const user = { assignments: { 'school-a': 'Principal' as const, 'school-b': 'Teacher' as const }, schoolRoles: { 'school-b': ['Teacher' as const, 'Principal' as const] } }
    expect(schoolsWithRole(user, 'Principal').sort()).toEqual(['school-a', 'school-b'])
    expect(schoolsWithRole(user, 'Accountant')).toEqual([])
    expect(schoolsWithRole(null, 'Principal')).toEqual([])
  })
})

describe('days', () => {
  const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
  const today = '2026-11-24'

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  })
  afterEach(() => resetSchoolContext())

  it('groups entries by the day they fell on in the school zone, keeping their order', () => {
    const entries = [
      { id: 'a', at: '2026-11-24T06:00:00.000Z' },
      // 18:30 UTC is already the next morning in Kathmandu.
      { id: 'b', at: '2026-11-23T18:30:00.000Z' },
      { id: 'c', at: '2026-11-23T18:00:00.000Z' },
      { id: 'd', at: '2026-11-20T06:00:00.000Z' },
      { id: 'e', at: 'not a time' },
    ]
    expect(groupByDay(entries, 'Asia/Kathmandu').map((g) => [g.day, g.entries.map((e) => e.id)])).toEqual([
      ['2026-11-24', ['a', 'b']],
      ['2026-11-23', ['c']],
      ['2026-11-20', ['d']],
      ['', ['e']],
    ])
    expect(groupByDay(entries.slice(1, 3), 'America/New_York').map((g) => g.day)).toEqual(['2026-11-23'])
    expect(groupByDay([], 'Asia/Kathmandu')).toEqual([])
  })

  it('heads a day Today or Yesterday, and drops the year only within this one', () => {
    const ctx = { today, language: 'en', t }
    expect(dayHeading('2026-11-24', ctx)).toBe('Today · 8 Mangsir 2083')
    expect(dayHeading('2026-11-23', ctx)).toBe('Yesterday · 7 Mangsir')
    expect(dayHeading('2026-11-20', ctx)).toBe('4 Mangsir')
    expect(dayHeading('2026-04-01', ctx)).toBe('18 Chaitra 2082')
    expect(dayHeading('', ctx)).toBe('Date not recorded')
  })

  it('follows the workspace calendar, and the UI language', async () => {
    broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'America/New_York', calendarSystem: 'gregorian' })
    expect(dayHeading('2026-11-23', { today, language: 'en', t })).toBe('Yesterday · Nov 23')
    expect(dayHeading('2025-11-23', { today, language: 'en', t })).toBe('Nov 23, 2025')
    resetSchoolContext()
    broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    await i18n.changeLanguage('ne')
    try {
      expect(dayHeading('2026-11-24', { today, language: 'ne', t })).toBe('आज · ८ मंसिर २०८३')
      expect(dayHeading('2026-11-23', { today, language: 'ne', t })).toBe('हिजो · ७ मंसिर')
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
