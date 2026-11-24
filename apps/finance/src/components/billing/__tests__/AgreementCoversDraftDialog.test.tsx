/** FIN-AG.7: issuing a draft an agreement covers offers an override with a reason to billing managers only. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const perm = vi.hoisted(() => ({ canManage: true }))

vi.mock('@edforge/abac', () => ({ usePermission: () => perm.canManage }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown>) => <div {...rest}>{children as React.ReactNode}</div> },
}))

import { AgreementCoversDraftDialog } from '../AgreementCoversDraftDialog'
import { parseAgreementCoversDraft } from '../../../lib/agreement-errors'

afterEach(() => {
  cleanup()
  perm.canManage = true
})

function renderDialog() {
  const onIssueAnyway = vi.fn()
  render(<AgreementCoversDraftDialog schoolId="s-1" agreementId="agr-1" onIssueAnyway={onIssueAnyway} isIssuing={false} onClose={vi.fn()} />)
  return { onIssueAnyway }
}

describe('AgreementCoversDraftDialog', () => {
  it('a manager issues anyway once the reason has 10 characters', () => {
    const { onIssueAnyway } = renderDialog()
    const button = screen.getByRole('button', { name: 'agreement.issueAnyway' })
    expect(button).toBeDisabled()
    fireEvent.change(screen.getByLabelText('agreement.overrideReasonLabel'), { target: { value: 'Family asked for it' } })
    fireEvent.click(button)
    expect(onIssueAnyway).toHaveBeenCalledWith('Family asked for it')
  })

  it('without billing:manage there is no override', () => {
    perm.canManage = false
    renderDialog()
    expect(screen.queryByRole('button', { name: 'agreement.issueAnyway' })).toBeNull()
    expect(screen.getByText('agreement.overrideRequiresManage')).toBeInTheDocument()
  })

  it('parses the 409 body', () => {
    const err = { response: { status: 409, data: { code: 'AGREEMENT_COVERS_DRAFT', agreementId: 'agr-1', invoiceId: 'inv-1' } } }
    expect(parseAgreementCoversDraft(err)).toEqual({ agreementId: 'agr-1', invoiceId: 'inv-1' })
    expect(parseAgreementCoversDraft({ response: { status: 409, data: { code: 'OTHER' } } })).toBeNull()
  })
})
