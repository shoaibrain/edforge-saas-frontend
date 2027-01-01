import { describe, it, expect } from 'vitest'
import { ACAD_UI_FLAGS, NO_SERVER_SWITCH, isAcadFlagOn, serverSwitchFor, withFlagOverrides, type AcadFlag, type AcadFlagState } from '../acad-flags'
import { FINANCE_NO_SERVER_SWITCH, FINANCE_UI_FLAGS, isFinanceFlagOn } from '../finance-flags'
import { internalTenantHashes, tenantHash } from '../tenant-hash'

const SWITCHES = { acadSectionClosedLock: true, acadRollNumbers: true }

describe('acad flag allowlist', () => {
  it('is internal-only until the tenant list names a school (held flags stay off)', () => {
    const held = ['acadTestRecords', 'acadStudentMerge', 'acadRederiveLetters', 'acadCourseArchive', 'acadScoreSharing']
    const released = ['acadTakeAttendancePage']
    expect(Object.entries(ACAD_UI_FLAGS).filter(([k]) => !held.includes(k) && !released.includes(k)).every(([, v]) => ['internal', 'sample'].includes(v))).toBe(true)
    expect(released.every((k) => ACAD_UI_FLAGS[k as AcadFlag] === 'all')).toBe(true)
    expect(held.every((k) => ACAD_UI_FLAGS[k as AcadFlag] === 'off')).toBe(true)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [])).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [tenantHash('t-1')], ACAD_UI_FLAGS, false, SWITCHES)).toBe(true)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', ['t-1'])).toBe(false)
  })

  it('no longer carries the retired wave-4 rollout flags (S2-10)', () => {
    expect(ACAD_UI_FLAGS).not.toHaveProperty('acadCourseDetail')
    expect(ACAD_UI_FLAGS).not.toHaveProperty('acadOverviewToday')
  })

  it('internal means only the tenants whose hash the build lists', () => {
    const flags = { ...ACAD_UI_FLAGS, acadCourseArchive: 'off' } as Record<AcadFlag, AcadFlagState>
    const ids = internalTenantHashes(` ${tenantHash('t-1')}, ${tenantHash('t-2').toUpperCase()} ,, t-3`)
    expect(ids).toEqual([tenantHash('t-1'), tenantHash('t-2')])
    expect(isAcadFlagOn('acadSectionClosedLock', 't-1', ids, flags, false, SWITCHES)).toBe(true)
    expect(isAcadFlagOn('acadSectionClosedLock', 't-3', ids, flags)).toBe(false)
    expect(isAcadFlagOn('acadSectionClosedLock', undefined, ids, flags)).toBe(false)
    expect(isAcadFlagOn('acadCourseArchive', 't-1', ids, flags)).toBe(false)
  })

  it('all means every tenant', () => {
    const flags = { ...ACAD_UI_FLAGS, acadRollNumbers: 'all' } as Record<AcadFlag, AcadFlagState>
    expect(isAcadFlagOn('acadRollNumbers', 'anyone', [], flags)).toBe(true)
  })

  it('applies dev/e2e overrides outside production only', () => {
    const raw = JSON.stringify({ acadRollNumbers: 'all', acadStandards: 'internal', nope: 'all', acadTestRecords: 'maybe' })
    const dev = withFlagOverrides(raw, false)
    expect(dev.acadRollNumbers).toBe('all')
    expect(dev.acadStandards).toBe('internal')
    expect(dev.acadTestRecords).toBe(ACAD_UI_FLAGS.acadTestRecords)
    expect('nope' in dev).toBe(false)
    expect(withFlagOverrides(raw, true)).toBe(ACAD_UI_FLAGS)
    expect(withFlagOverrides('{not json', false)).toBe(ACAD_UI_FLAGS)
    expect(withFlagOverrides(undefined, false)).toBe(ACAD_UI_FLAGS)
  })
})

describe("a 'sample' flag", () => {
  const flags = { ...ACAD_UI_FLAGS, acadRollNumbers: 'sample' } as Record<AcadFlag, AcadFlagState>

  it('is on only in the capture build, for its sample school', () => {
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [tenantHash('t-1')], flags, true)).toBe(true)
    expect(isAcadFlagOn('acadRollNumbers', 't-2', [tenantHash('t-1')], flags, true)).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [tenantHash('t-1')], flags)).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [tenantHash('t-1')], flags, false)).toBe(false)
  })
})

describe("an 'internal' flag with a server switch", () => {
  const ids = [tenantHash('t-1')]
  const acad = (flag: AcadFlag, switches?: Record<string, boolean>) => isAcadFlagOn(flag, 't-1', ids, ACAD_UI_FLAGS, false, switches)

  it('needs the server to say yes: off when it says no, says nothing, or has not answered', () => {
    expect(acad('acadRollNumbers', { acadRollNumbers: true })).toBe(true)
    expect(acad('acadRollNumbers', { acadRollNumbers: false })).toBe(false)
    expect(acad('acadRollNumbers', {})).toBe(false)
    expect(acad('acadRollNumbers', undefined)).toBe(false)
  })

  it('ties staff reminders to the staff messages switch', () => {
    expect(serverSwitchFor('acadStaffReminders')).toBe('acadStaffMessages')
    expect(acad('acadStaffReminders', { acadStaffMessages: true })).toBe(true)
    expect(acad('acadStaffReminders', { acadStaffReminders: true })).toBe(false)
  })

  it('leaves the parts the server has no switch for to the school list alone', () => {
    for (const flag of NO_SERVER_SWITCH) expect(acad(flag)).toBe(['internal', 'all'].includes(ACAD_UI_FLAGS[flag]))
    for (const flag of FINANCE_NO_SERVER_SWITCH) expect(isFinanceFlagOn(flag, 't-1', ids)).toBe(FINANCE_UI_FLAGS[flag] === 'internal')
    expect(isFinanceFlagOn('finCheques', 't-1', ids)).toBe(false)
  })

  it('never turns on for a school outside the list, whatever the server says', () => {
    expect(isAcadFlagOn('acadRollNumbers', 't-2', ids, ACAD_UI_FLAGS, false, { acadRollNumbers: true })).toBe(false)
  })
})
