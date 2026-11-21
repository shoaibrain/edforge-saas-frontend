import { describe, it, expect } from 'vitest'
import type { AgreementDetail, FeeStructure } from '@edforge/types'
import { changeDto, changeView, draftOf } from '../change-model'

const detail = {
  id: 'agr', version: 4, termsVersion: 2, status: 'active', effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13',
  studentIds: ['sita', 'anu'], coveredFeeTypes: ['transport', 'hostel'], notes: 'Signed at the office.',
  terms: { agreementType: 'fixed_total', totalAmount: 100000, allocation: [{ studentId: 'sita', amount: 50000 }, { studentId: 'anu', amount: 50000 }] },
  students: [
    { studentId: 'sita', resolved: true, progress: { allocation: 50000, billed: 30000, paid: 30000, outstanding: 0, notYetBilled: 20000, invoiceCount: 1 } },
    { studentId: 'anu', resolved: true, progress: { allocation: 50000, billed: 30000, paid: 30000, outstanding: 0, notYetBilled: 20000, invoiceCount: 1 } },
  ],
  relatedInvoices: [{ invoiceId: 'i1', invoiceNumber: 'INV-1', status: 'paid', amount: 60000, issuedDate: '2026-08-01' }],
} as unknown as AgreementDetail
const structures = [
  { id: 'tr', feeType: 'transport', name: 'Transport', amount: 1000, frequency: 'monthly', isActive: true, gradeLevels: [] },
  { id: 'ho', feeType: 'hostel', name: 'Hostel', amount: 3000, frequency: 'monthly', isActive: true, gradeLevels: [] },
] as unknown as FeeStructure[]
const grades = new Map<string, string | undefined>()
const today = '2026-12-16'

describe('Change terms', () => {
  it('starts from version 1 with what it still has to bill, and refuses an unchanged version 2', () => {
    const d = { ...draftOf(detail, today), why: 'Anu left the hostel' }
    expect(d.rest).toBe(40000)
    expect(changeView(detail, d, structures, grades, 'ad', today).blocks).toEqual(['unchanged'])
  })

  it('keeps what each child was billed and shares the new rest like standard', () => {
    const d = { ...draftOf(detail, today), rest: 30000, why: 'Anu left the hostel' }
    const v = changeView(detail, d, structures, grades, 'ad', today)
    expect(v.blocks).toEqual([])
    expect(v.restV2).toBe(30000)
    expect(v.children.map((c) => c.totalV2)).toEqual([45000, 45000])
    const dto = changeDto(detail, d, v)
    expect(dto).toMatchObject({ version: 4, agreementType: 'fixed_total', terms: { totalAmount: 90000 } })
    expect(dto.studentIds).toBeUndefined()
    expect(dto.notes).toBe('Signed at the office.\nv3: Anu left the hostel')
  })

  it('sends studentIds and coveredFeeTypes only when they change', () => {
    const d = { ...draftOf(detail, today), feeTypes: ['transport'], studentIds: ['sita'], rest: 10000, why: 'Anu left the school' }
    const dto = changeDto(detail, d, changeView(detail, d, structures, grades, 'ad', today))
    expect(dto).toMatchObject({ studentIds: ['sita'], coveredFeeTypes: ['transport'], terms: { allocation: [{ studentId: 'sita', amount: 40000 }] } })
  })

  it('a change from a day already billed waits on the backend; a later day writes now', () => {
    const base = { ...draftOf(detail, today), rest: 30000, why: 'From Shrawan', from: 'date' as const }
    expect(changeView(detail, { ...base, fromDate: '2026-07-17' }, structures, grades, 'ad', today)).toMatchObject({ billedAfter: 1, action: 'pending' })
    expect(changeView(detail, { ...base, fromDate: '2026-12-16' }, structures, grades, 'ad', today)).toMatchObject({ billedAfter: 0, action: 'patch' })
  })

  it('asks for a reason and keeps the day inside the term', () => {
    const d = { ...draftOf(detail, today), rest: 30000, from: 'date' as const, fromDate: '2027-05-01', why: 'no' }
    expect(changeView(detail, d, structures, grades, 'ad', today).blocks).toEqual(['date', 'reason'])
  })

  it('keeps a child billed in full at their version 1 share and gives the rest to the others', () => {
    const billedSita = {
      ...detail,
      students: [
        { studentId: 'sita', resolved: true, progress: { allocation: 50000, billed: 50000, paid: 50000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
        { studentId: 'anu', resolved: true, progress: { allocation: 50000, billed: 0, paid: 0, outstanding: 0, notYetBilled: 50000, invoiceCount: 0 } },
      ],
    } as unknown as AgreementDetail
    const d = { ...draftOf(billedSita, today), rest: 30000, why: 'Anu boards less' }
    const v = changeView(billedSita, d, structures, grades, 'ad', today)
    expect(v.children.map((c) => [c.studentId, c.totalV2, c.locked])).toEqual([['sita', 50000, true], ['anu', 30000, false]])
    expect(v.blocks).toEqual([])
  })

  it('refuses adding a fee once anything is billed, and a rest with no one left to take it', () => {
    const all = {
      ...detail,
      students: detail.students!.map((s) => ({ ...s, progress: { ...s.progress!, billed: 50000, notYetBilled: 0 } })),
    } as unknown as AgreementDetail
    const widen = { ...draftOf(all, today), feeTypes: ['transport', 'hostel', 'exam'], why: 'Add exams' }
    expect(changeView(all, widen, structures, grades, 'ad', today).blocks).toContain('widen')
    const rest = { ...draftOf(all, today), rest: 5000, why: 'Lower the rest' }
    expect(changeView(all, rest, structures, grades, 'ad', today).blocks).toContain('noOpen')
  })

  it('refuses a child left at nothing', () => {
    const d = { ...draftOf(detail, today), studentIds: ['sita', 'anu', 'new'], rest: 0, why: 'Add a child' }
    expect(changeView(detail, d, structures, grades, 'ad', today).blocks).toContain('price')
  })

  it('a day still to come waits on the backend, since the PATCH applies at once', () => {
    const d = { ...draftOf(detail, today), rest: 30000, why: 'From Magh', from: 'date' as const, fromDate: '2027-01-15' }
    expect(changeView(detail, d, structures, grades, 'ad', today).action).toBe('pending')
  })

  it('keeps a per-student line\'s fee-structure pin', () => {
    const per = {
      ...detail,
      terms: { agreementType: 'per_student', lines: [{ studentId: 'sita', feeType: 'transport', feeStructureId: 'tr-route-2', amount: 9000 }] },
      studentIds: ['sita'], coveredFeeTypes: ['transport'],
    } as unknown as AgreementDetail
    const d = { ...draftOf(per, today), cells: { 'sita|transport': 8000 }, why: 'Cheaper route' }
    const dto = changeDto(per, d, changeView(per, d, structures, grades, 'ad', today))
    expect(dto.terms).toEqual({ agreementType: 'per_student', lines: [{ studentId: 'sita', feeType: 'transport', amount: 8000, feeStructureId: 'tr-route-2' }] })
  })
})
