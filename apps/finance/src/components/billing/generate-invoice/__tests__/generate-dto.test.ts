import { describe, it, expect } from 'vitest'
import type { BulkPreviewResponse, StudentSearchResult } from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'
import {
  buildBatchDto,
  buildSingleDto,
  parseMoney,
  serverGradeCheck,
  singleInvoiceTotals,
  summarizeBatchCheck,
  summarizeServerCheck,
} from '../generate-dto'
import { defaultSettings, type CustomLine, type InvoiceSettings } from '../types'

const settings = (over: Partial<InvoiceSettings> = {}): InvoiceSettings => ({
  ...defaultSettings(new Date(2026, 10, 12)),
  academicYear: '2083-academic-year',
  billingPeriod: 'First Term',
  ...over,
})

const fee = (id: string, amount: number, gradeLevels: string[] = [], over: Partial<FeeStructure> = {}) =>
  ({ id, name: id, amount, taxRate: 0, gradeLevels, isActive: true, feeType: 'tuition', frequency: 'annual', ...over }) as FeeStructure

const student = (id: string, grade: string): StudentSearchResult => ({
  studentId: id,
  firstName: id,
  lastName: '',
  fullName: id,
  currentGradeLevel: grade,
  status: 'active',
})

const line = (name: string, amount: string): CustomLine => ({ id: name, name, amount, feeType: 'miscellaneous' })

const preview = (over: Partial<BulkPreviewResponse> = {}): BulkPreviewResponse => ({
  studentCount: 0,
  eligibleCount: 0,
  duplicateCount: 0,
  estimatedDurationSec: 1,
  ...over,
})

describe('parseMoney', () => {
  it('reads typed amounts and treats blank or partial text as 0', () => {
    expect(parseMoney('1250.5')).toBe(1250.5)
    expect(parseMoney('')).toBe(0)
    expect(parseMoney('.')).toBe(0)
    expect(parseMoney(undefined)).toBe(0)
  })
})

describe('singleInvoiceTotals', () => {
  it('takes discounts off before tax, and adds one-off charges', () => {
    const totals = singleInvoiceTotals(
      [fee('tuition', 1000, [], { taxRate: 13 }), fee('bus', 900)],
      { tuition: '200' },
      [line('Picnic', '500')],
      'One-off',
    )
    expect(totals.feesSubtotal).toBe(1900)
    expect(totals.discountTotal).toBe(200)
    expect(totals.taxTotal).toBe(104)
    expect(totals.oneOffSubtotal).toBe(500)
    expect(totals.total).toBe(2304)
    expect(totals.overDiscounted).toEqual([])
  })

  it('flags a discount larger than its fee and never bills below zero', () => {
    const totals = singleInvoiceTotals([fee('bus', 900)], { bus: '1000' }, [], 'One-off')
    expect(totals.overDiscounted).toEqual(['bus'])
    expect(totals.total).toBe(0)
  })
})

describe('buildSingleDto', () => {
  const base = {
    studentId: 's-1',
    feeStructureIds: ['tuition', 'bus'],
    discounts: { tuition: '150', bus: '' },
    customLines: [line('Picnic', '500'), line('', '')],
    fallbackName: 'One-off',
  }

  it('issues in the same call when asked, with only the discounts and one-offs entered', () => {
    const dto = buildSingleDto({ ...base, settings: settings(), issue: true })
    expect(dto).toEqual({
      studentId: 's-1',
      feeStructureIds: ['tuition', 'bus'],
      academicYear: '2083-academic-year',
      billingPeriod: 'First Term',
      dueDate: '2026-12-12',
      discounts: [{ feeStructureId: 'tuition', amount: 150 }],
      customLineItems: [{ name: 'Picnic', amount: 500, feeType: 'miscellaneous' }],
      autoIssue: true,
    })
  })

  it('saves a draft by leaving autoIssue out', () => {
    expect(buildSingleDto({ ...base, settings: settings(), issue: false })).not.toHaveProperty('autoIssue')
  })

  it('sends includeBalanceBroughtForward only to turn it off', () => {
    const on = buildSingleDto({ ...base, settings: settings(), issue: true })
    const off = buildSingleDto({ ...base, settings: settings({ includeBalanceBroughtForward: false }), issue: true })
    expect(on).not.toHaveProperty('includeBalanceBroughtForward')
    expect(off.includeBalanceBroughtForward).toBe(false)
  })

  it('sends the student’s grade when known, so the server checks the fee rules', () => {
    expect(buildSingleDto({ ...base, gradeLevel: '4', settings: settings(), issue: false }).gradeLevel).toBe('4')
    expect(buildSingleDto({ ...base, settings: settings(), issue: false })).not.toHaveProperty('gradeLevel')
  })
})

describe('buildBatchDto', () => {
  it('sends whole grades as grade codes', () => {
    const dto = buildBatchDto({
      target: { kind: 'grades', gradeLevels: ['1', '2'] },
      feeStructureIds: ['f1'],
      customLines: [],
      settings: settings({ notes: '  Pay at the counter ' }),
      fallbackName: 'One-off',
    })
    expect(dto).toMatchObject({ selectionMode: 'grades', gradeLevels: ['1', '2'], notes: 'Pay at the counter' })
    expect(dto).not.toHaveProperty('skipZeroTotal')
    expect(dto).not.toHaveProperty('studentIds')
    expect(dto).not.toHaveProperty('customLineItems')
  })

  it('sends picked students by id', () => {
    const dto = buildBatchDto({
      target: { kind: 'students', studentIds: ['a', 'b'] },
      feeStructureIds: ['f1'],
      customLines: [line('Picnic', '200')],
      settings: settings({ includeBalanceBroughtForward: false }),
      fallbackName: 'One-off',
    })
    expect(dto).toMatchObject({
      selectionMode: 'students',
      studentIds: ['a', 'b'],
      customLineItems: [{ name: 'Picnic', amount: 200, feeType: 'miscellaneous' }],
      includeBalanceBroughtForward: false,
    })
    expect(dto).not.toHaveProperty('gradeLevels')
  })
})

describe('summarizeBatchCheck', () => {
  const fees = [fee('exam', 2000), fee('g1', 3000, ['1']), fee('g2', 15000, ['2'])]
  const selected = { exam: true, g1: true, g2: true } as const
  const g1 = [student('a1', '1'), student('a2', '1')]
  const g2 = [student('b1', '2'), student('b2', '2'), student('b3', '2')]

  it('prices each grade by its own fees', () => {
    const check = summarizeBatchCheck(
      [{ grade: '1', students: g1 }, { grade: '2', students: g2 }],
      fees,
      selected,
      [],
    )
    expect(check.grades.map((g) => [g.grade, g.invoices, g.total, g.eachAmount])).toEqual([
      ['1', 2, 10000, 5000],
      ['2', 3, 51000, 17000],
    ])
    expect(check).toMatchObject({ students: 5, invoices: 5, total: 61000, average: 12200 })
  })

  it('names the duplicates the server lists, with the invoice that bills them', () => {
    const check = summarizeBatchCheck(
      [{
        grade: '2',
        students: g2,
        preview: preview({ studentCount: 3, duplicateCount: 1, duplicates: [{ studentId: 'b2', invoiceId: 'i9', invoiceNumber: 'INV-9' }] }),
      }],
      fees,
      selected,
      [],
    )
    const grade = check.grades[0]
    expect(grade).toMatchObject({ invoices: 2, duplicates: 1, duplicatesNamed: true, total: 34000 })
    expect(grade.students.find((s) => s.studentId === 'b2')).toMatchObject({
      excluded: 'duplicate',
      billedOn: { invoiceId: 'i9', invoiceNumber: 'INV-9' },
    })
  })

  it('takes an older server’s unnamed duplicates off the total without naming anyone', () => {
    const check = summarizeBatchCheck(
      [{ grade: '2', students: g2, preview: preview({ studentCount: 3, duplicateCount: 2 }) }],
      fees,
      selected,
      [],
    )
    const grade = check.grades[0]
    expect(grade).toMatchObject({ invoices: 1, duplicates: 2, duplicatesNamed: false, total: 17000 })
    expect(grade.students.some((s) => s.excluded)).toBe(false)
  })

  it('prices agreement students by the agreement and leaves out the blocked ones', () => {
    const check = summarizeBatchCheck(
      [{
        grade: '2',
        students: g2,
        preview: preview({
          students: [
            { studentId: 'b1', billingSource: 'agreement', suppressedFeeStructureIds: ['g2'], agreementAmount: 9000 },
            { studentId: 'b3', billingSource: 'agreement', agreementBlocked: true },
          ],
        }),
      }],
      fees,
      selected,
      [],
    )
    const grade = check.grades[0]
    expect(grade).toMatchObject({ invoices: 2, agreementPriced: 1, agreementBlocked: 1, total: 11000 + 17000 })
    expect(check.nothingToBill).toBe(1)
  })

  it('skips students with no fee only when the server says it does', () => {
    const onlyG1 = { g1: true } as const
    const without = summarizeBatchCheck([{ grade: '2', students: g2 }], fees, onlyG1, [])
    expect(without.grades[0].noFee).toBe(0)
    const withSkip = summarizeBatchCheck(
      [{ grade: '2', students: g2, preview: preview({ noApplicableFeesCount: 3 }) }],
      fees,
      onlyG1,
      [],
    )
    expect(withSkip.grades[0]).toMatchObject({ noFee: 3, invoices: 0 })
  })

  it('bills VAT per line the way the server does', () => {
    const taxed = [fee('tuition', 50000, [], { taxRate: 13 })]
    const check = summarizeBatchCheck([{ grade: '1', students: g1 }], taxed, { tuition: true }, [])
    expect(check.grades[0]).toMatchObject({ eachAmount: 56500, total: 113000 })
  })
})

describe('summarizeServerCheck', () => {
  const g2 = [student('b1', '2'), student('b2', '2')]
  const line = (total: number) => ({ feeStructureId: 'g2', kind: 'fee' as const, name: 'Grade 2 fee', amount: total, discount: 0, taxAmount: 0, total })

  it('uses the server’s per-student lines, totals and reasons', () => {
    const check = summarizeServerCheck([
      {
        grade: '2',
        students: g2,
        preview: preview({
          studentCount: 2,
          students: [
            { studentId: 'b1', billingSource: 'standard', status: 'billable', lines: [line(17000)], total: 16000 },
            { studentId: 'b2', billingSource: 'standard', status: 'duplicate', duplicateInvoice: { invoiceId: 'i9', invoiceNumber: 'INV-9' }, lines: [], total: 0 },
          ],
        }),
      },
    ])!
    expect(check).toMatchObject({ invoices: 1, duplicates: 1, total: 16000 })
    expect(check.grades[0].students.find((s) => s.studentId === 'b2')).toMatchObject({
      studentName: 'b2',
      excluded: 'duplicate',
      billedOn: { invoiceId: 'i9', invoiceNumber: 'INV-9' },
    })
  })

  it('lists students the server could not check, outside the invoices and the total', () => {
    const check = summarizeServerCheck([
      {
        grade: '2',
        students: g2,
        preview: preview({
          studentCount: 2,
          students: [
            { studentId: 'b1', billingSource: 'standard', status: 'billable', lines: [line(17000)], total: 17000 },
            { studentId: 'b2', billingSource: 'standard', status: 'unavailable', error: 'timeout', lines: [], total: 0 },
          ],
        }),
      },
    ])!
    expect(check).toMatchObject({ invoices: 1, total: 17000 })
    expect(check.grades[0]).toMatchObject({ unchecked: 1, invoices: 1 })
    expect(check.grades[0].students.find((s) => s.studentId === 'b2')?.excluded).toBe('unchecked')
  })

  it('is null when a preview has no per-student lines (an older backend)', () => {
    expect(summarizeServerCheck([{ grade: '2', students: g2, preview: preview({ studentCount: 2 }) }])).toBeNull()
  })
})

describe('serverGradeCheck', () => {
  const line = (total: number) => ({ feeStructureId: 'g2', kind: 'fee' as const, name: 'Grade 2 fee', amount: total, discount: 0, taxAmount: 0, total })
  const row = (studentId: string, over: Record<string, unknown> = {}) => ({
    studentId,
    billingSource: 'standard' as const,
    status: 'billable' as const,
    lines: [line(17000)],
    total: 17000,
    ...over,
  })

  it('names a student from the server’s row, and marks one the page did not list', () => {
    const grade = serverGradeCheck({
      grade: '2',
      students: [student('b1', '2')],
      preview: preview({ studentCount: 2, students: [row('b1'), row('n1', { studentName: 'New One' })] }),
    })!
    expect(grade.students.find((s) => s.studentId === 'n1')).toMatchObject({ studentName: 'New One', offRoster: true })
    expect(grade.students.find((s) => s.studentId === 'b1')?.offRoster).toBeUndefined()
  })

  it('takes the count, and calls nobody unlisted, when the page has no list for the grade', () => {
    const grade = serverGradeCheck({
      grade: '2',
      students: [],
      rosterCount: 2,
      preview: preview({ studentCount: 2, students: [row('b1'), row('b2')] }),
    })!
    expect(grade).toMatchObject({ rosterCount: 2, serverCount: 2, invoices: 2 })
    expect(grade.students.some((s) => s.offRoster)).toBe(false)
  })

  it('carries the agreement notice and the agreement-priced fee blocker per student', () => {
    const grade = serverGradeCheck({
      grade: '2',
      students: [student('b1', '2'), student('b2', '2')],
      preview: preview({
        studentCount: 2,
        students: [
          row('b1', { notices: [{ code: 'ALREADY_PRICED_BY_AGREEMENT', message: 'skipped' }] }),
          row('b2', { blockers: [{ code: 'FEE_PRICED_BY_AGREEMENT', message: 'priced', invoiceId: 'i7', invoiceNumber: 'INV-7' }] }),
        ],
      }),
    })!
    expect(grade.students.find((s) => s.studentId === 'b1')?.alreadyPricedByAgreement).toBe(true)
    expect(grade.students.find((s) => s.studentId === 'b2')?.feePricedByAgreement).toEqual({ invoiceId: 'i7', invoiceNumber: 'INV-7' })
  })
})
