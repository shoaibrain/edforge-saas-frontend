import { describe, it, expect } from 'vitest'
import { ACAD_UI_FLAGS, internalTenantIds, isAcadFlagOn, type AcadFlag, type AcadFlagState } from '../acad-flags'

describe('acad flag allowlist', () => {
  it('starts with every flag off', () => {
    expect(Object.values(ACAD_UI_FLAGS).every((v) => v === 'off')).toBe(true)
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
})
