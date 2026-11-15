/**
 * Wave 2 leftover: the batch check says what One student says about
 * agreements — the ALREADY_PRICED_BY_AGREEMENT notice and the
 * FEE_PRICED_BY_AGREEMENT blocker, per student, with the invoice link.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { BatchCheck as BatchCheckData, CheckedStudent } from '../generate-dto'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params }: { children: React.ReactNode; params?: { invoiceId?: string } }) => (
    <a href={`/invoices/${params?.invoiceId ?? ''}`}>{children}</a>
  ),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.invoice !== undefined ? `${k}|${o.invoice}` : k),
  }),
}))

import { BatchCheck } from '../BatchCheck'

afterEach(cleanup)

const stu = (studentId: string, over: Partial<CheckedStudent> = {}): CheckedStudent => ({
  studentId,
  studentName: studentId,
  gradeLevel: '2',
  lines: [],
  subtotal: 100,
  total: 100,
  ...over,
})

const check = (students: CheckedStudent[]): BatchCheckData => ({
  grades: [{
    grade: '2', rosterCount: students.length, invoices: students.length, duplicates: 0, duplicatesNamed: true,
    agreementPriced: 0, agreementBlocked: 0, noFee: 0, unchecked: 0, total: 100 * students.length, students,
  }],
  students: students.length, invoices: students.length, duplicates: 0, agreementPriced: 0, nothingToBill: 0,
  total: 100 * students.length, average: 100,
})

const renderCheck = (data: BatchCheckData) =>
  render(
    <BatchCheck check={data} period="First Term" waiting={false} loading={false} failed={false} fromServer tuitionMissing={[]} format={(n) => String(n)} />,
  )

describe('BatchCheck — agreement notices', () => {
  it('shows the already-priced notice on the student', () => {
    renderCheck(check([stu('Asha', { alreadyPricedByAgreement: true }), stu('Bina')]))
    expect(screen.getByText('agreement.alreadyPricedNotice')).toBeInTheDocument()
    expect(screen.queryByText('Bina')).not.toBeInTheDocument()
  })

  it('shows the agreement-priced fee blocker with a link to the invoice', () => {
    renderCheck(check([stu('Asha', { feePricedByAgreement: { invoiceId: 'i7', invoiceNumber: 'INV-7' } })]))
    expect(screen.getByRole('alert')).toHaveTextContent('agreement.feePricedByAgreementInvoice|INV-7')
    expect(screen.getByRole('link', { name: 'agreement.viewExistingInvoice' })).toHaveAttribute('href', '/invoices/i7')
  })

  it('shows neither when the server sends neither', () => {
    renderCheck(check([stu('Asha')]))
    expect(screen.queryByText('agreement.alreadyPricedNotice')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
