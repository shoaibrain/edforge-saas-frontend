import { describe, it, expect } from 'vitest'
import { ACAD_UI_FLAGS, internalTenantIds, isAcadFlagOn, withFlagOverrides, type AcadFlag, type AcadFlagState } from '../acad-flags'

describe('acad flag allowlist', () => {
  it('is internal-only until the tenant list names a school (four held flags stay off)', () => {
    const held = ['acadTestRecords', 'acadStudentMerge', 'acadRederiveLetters', 'acadCourseArchive']
    expect(Object.entries(ACAD_UI_FLAGS).filter(([k]) => !held.includes(k)).every(([, v]) => ['internal', 'sample'].includes(v))).toBe(true)
    expect(held.every((k) => ACAD_UI_FLAGS[k as AcadFlag] === 'off')).toBe(true)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', [])).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', ['t-1'])).toBe(true)
  })

  it('no longer carries the retired wave-4 rollout flags (S2-10)', () => {
    expect(ACAD_UI_FLAGS).not.toHaveProperty('acadCourseDetail')
    expect(ACAD_UI_FLAGS).not.toHaveProperty('acadOverviewToday')
  })

  it('internal means only the tenants listed in the env', () => {
    const flags = { ...ACAD_UI_FLAGS, acadCourseArchive: 'off' } as Record<AcadFlag, AcadFlagState>
    const ids = internalTenantIds(' t-1, t-2 ,,')
    expect(ids).toEqual(['t-1', 't-2'])
    expect(isAcadFlagOn('acadSectionClosedLock', 't-1', ids, flags)).toBe(true)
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
    expect(isAcadFlagOn('acadRollNumbers', 't-1', ['t-1'], flags, true)).toBe(true)
    expect(isAcadFlagOn('acadRollNumbers', 't-2', ['t-1'], flags, true)).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', ['t-1'], flags)).toBe(false)
    expect(isAcadFlagOn('acadRollNumbers', 't-1', ['t-1'], flags, false)).toBe(false)
  })
})
