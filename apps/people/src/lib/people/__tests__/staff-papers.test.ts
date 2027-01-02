/** The order a staff member's papers stand in, and which one the page warns about. */
import { describe, expect, it } from 'vitest'
import { daysLeft, mayAdd, onShelf, paperToRenew, tileSize, type StaffPaper } from '../staff-papers'

const TODAY = '2027-02-10'
let n = 0
const paper = (documentType: string, more: Partial<StaffPaper> = {}) => ({ documentId: `d${++n}`, documentType, status: 'ready', uploadedAt: '2026-08-01T00:00:00.000Z', ...more }) as StaffPaper

describe('the paper to renew', () => {
  it('is the one that runs out first within 60 days, or has run out', () => {
    const soon = paper('licence', { expiresOn: '2027-02-23' })
    const out = paper('staff_id_copy', { expiresOn: '2027-01-31' })
    const later = paper('qualification', { expiresOn: '2027-04-12' })
    expect(paperToRenew([later, soon], TODAY)).toBe(soon)
    expect(paperToRenew([later, soon, out], TODAY)).toBe(out)
    expect(paperToRenew([later], TODAY)).toBeUndefined()
    expect(daysLeft(soon, TODAY)).toBe(13)
  })
  it('is not one a later copy already replaced, nor one still being checked', () => {
    const old = paper('licence', { expiresOn: '2027-02-23' })
    expect(paperToRenew([old, paper('licence', { expiresOn: '2032-02-23' })], TODAY)).toBeUndefined()
    expect(paperToRenew([old, paper('licence', { expiresOn: '2032-02-23', status: 'scanning' })], TODAY)).toBe(old)
  })
})

describe('the shelf', () => {
  it('stands a file being checked first, then the paper to renew, then by kind, and leaves out a file never sent', () => {
    const photo = paper('staff_photo')
    const letter = paper('appointment_letter')
    const copy = paper('staff_id_copy', { expiresOn: '2027-02-20' })
    const licence = paper('licence', { expiresOn: '2030-01-01' })
    const checking = paper('licence', { status: 'scanning' })
    expect(onShelf([photo, letter, paper('licence', { status: 'pending' }), licence, copy, checking], TODAY)).toEqual([checking, copy, licence, letter, photo])
  })
  it('gives a wide paper the height of a tall neighbour on a phone, and none beside another wide one', () => {
    expect(tileSize(['licence', 'staff_id_copy'], 0, 200, 170)).toEqual({ size: { w: 170 }, stand: undefined })
    expect(tileSize(['appointment_letter', 'qualification'], 1, 200, 170)).toEqual({ size: { w: 170 }, stand: 200 })
    expect(tileSize(['appointment_letter'], 0, 160)).toEqual({ size: { h: 160 } })
  })
})

it('lets the vice principal add all but the letter, and a teacher nothing', () => {
  expect(mayAdd(['TenantAdmin'])).toContain('appointment_letter')
  expect(mayAdd(['VicePrincipal'])).not.toContain('appointment_letter')
  expect(mayAdd(['VicePrincipal'])).toContain('licence')
  expect(mayAdd(['Teacher'])).toEqual([])
})
