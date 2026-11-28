import { describe, it, expect } from 'vitest'
import { ACAD_UI_FLAGS, internalTenantIds, isAcadFlagOn, withFlagOverrides, type AcadFlag, type AcadFlagState } from '../acad-flags'

describe('acad flag allowlist', () => {
  it('starts with every flag off (wave-4 flags are on for the Vercel preview only)', () => {
    const wave4 = new Set(['acadExamsList', 'acadExamForm', 'acadExamDetail', 'acadCourseDetail', 'acadOverviewToday'])
    expect(Object.entries(ACAD_UI_FLAGS).every(([flag, v]) => v === 'off' || wave4.has(flag))).toBe(true)
  })

  it('internal means only the tenants listed in the env', () => {
    const flags = { ...ACAD_UI_FLAGS, acadSectionClosedLock: 'internal' } as Record<AcadFlag, AcadFlagState>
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
    const raw = JSON.stringify({ acadExamsList: 'all', acadExamDetail: 'internal', nope: 'all', acadExamForm: 'maybe' })
    const dev = withFlagOverrides(raw, false)
    expect(dev.acadExamsList).toBe('all')
    expect(dev.acadExamDetail).toBe('internal')
    expect(dev.acadExamForm).toBe(ACAD_UI_FLAGS.acadExamForm)
    expect('nope' in dev).toBe(false)
    expect(withFlagOverrides(raw, true)).toBe(ACAD_UI_FLAGS)
    expect(withFlagOverrides('{not json', false)).toBe(ACAD_UI_FLAGS)
    expect(withFlagOverrides(undefined, false)).toBe(ACAD_UI_FLAGS)
  })
})
