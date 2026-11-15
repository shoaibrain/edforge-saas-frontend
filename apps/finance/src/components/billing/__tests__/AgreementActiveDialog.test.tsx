/**
 * FIN-AG.0: once the term is priced (the 409 names the existing invoice), an
 * override would bill the covered fees twice, so it is not offered.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const perm = vi.hoisted(() => ({ canManage: true }))

vi.mock('@edforge/abac', () => ({ usePermission: () => perm.canManage }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params }: { children: React.ReactNode; params?: { invoiceId?: string } }) => (
    <a href={`/invoices/${params?.invoiceId ?? ''}`}>{children}</a>
  ),
}))
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown>) => <div {...rest}>{children as React.ReactNode}</div> },
}))

import { AgreementActiveDialog } from '../AgreementActiveDialog'

afterEach(() => {
  cleanup()
  perm.canManage = true
})

function renderDialog(existingInvoiceId?: string) {
  const onOverride = vi.fn()
  const onClose = vi.fn()
  render(
    <AgreementActiveDialog
      schoolId="s-1"
      agreementId="agr-1"
      existingInvoiceId={existingInvoiceId}
      coveredFeeTypes={['tuition']}
      onOverride={onOverride}
      isOverriding={false}
      onClose={onClose}
    />,
  )
  return { onOverride, onClose }
}

describe('AgreementActiveDialog', () => {
  it('an already-priced term offers only "View existing invoice" and "Keep agreement"', () => {
    const { onClose } = renderDialog('inv-1')
    expect(screen.queryByRole('button', { name: 'agreement.overrideGenerate' })).toBeNull()
    expect(screen.getByRole('link', { name: 'agreement.viewExistingInvoice' })).toHaveAttribute('href', '/invoices/inv-1')
    expect(screen.getByText('agreement.alreadyPricedTitle')).toBeInTheDocument()
    expect(screen.getByText('agreement.alreadyPricedGuidance')).toBeInTheDocument()
    expect(screen.queryByText('agreement.overrideRequiresManage')).toBeNull()
    expect(screen.queryByLabelText('agreement.overrideReasonLabel')).toBeNull()
    // The only other button is the agreement id's copy control.
    const actions = screen.getAllByRole('button').map((b) => b.textContent).filter((text) => text !== '⧉')
    expect(actions).toEqual(['agreement.keepAgreement'])
    fireEvent.click(screen.getByRole('button', { name: 'agreement.keepAgreement' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('an unpriced term (no existing invoice) still offers the override to a manager', () => {
    const { onOverride } = renderDialog()
    expect(screen.queryByRole('link', { name: 'agreement.viewExistingInvoice' })).toBeNull()
    expect(screen.queryByText('agreement.alreadyPricedGuidance')).toBeNull()
    fireEvent.change(screen.getByLabelText('agreement.overrideReasonLabel'), { target: { value: '  Family asked for catalog fees  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'agreement.overrideGenerate' }))
    expect(onOverride).toHaveBeenCalledWith('Family asked for catalog fees')
  })

  it('the override needs a reason of at least 10 characters (FIN-AG.6)', () => {
    const { onOverride } = renderDialog()
    const button = screen.getByRole('button', { name: 'agreement.overrideGenerate' })
    expect(button).toBeDisabled()
    fireEvent.change(screen.getByLabelText('agreement.overrideReasonLabel'), { target: { value: 'too short' } })
    fireEvent.blur(screen.getByLabelText('agreement.overrideReasonLabel'))
    expect(button).toBeDisabled()
    expect(screen.getByText('agreement.overrideReasonTooShort')).toBeInTheDocument()
    fireEvent.click(button)
    expect(onOverride).not.toHaveBeenCalled()
  })

  it('without billing:manage an unpriced term shows the permission note and no override', () => {
    perm.canManage = false
    renderDialog()
    expect(screen.getByText('agreement.overrideRequiresManage')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'agreement.overrideGenerate' })).toBeNull()
  })
})
