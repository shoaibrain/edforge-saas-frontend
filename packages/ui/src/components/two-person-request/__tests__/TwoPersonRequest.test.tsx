import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { axeViolations } from '../../../__tests__/axe'
import { resolveViewerIsProposer } from '../adapters'
import {
  TwoPersonProposeBar,
  TwoPersonRequest,
  TwoPersonRequestBadge,
  type RequestPersonId,
  type TwoPersonRequestState,
} from '../TwoPersonRequest'

const asUser = (id: string): RequestPersonId => ({ id, idSpace: 'user' })
const kishor = { ...asUser('u-kishor'), firstName: 'Kishor', fullName: 'Kishor KC', role: 'Accountant' as const }
const gita = { ...asUser('u-gita'), firstName: 'Gita', fullName: 'Gita Adhikari' }
const bishnu = { ...asUser('u-bishnu'), firstName: 'Bishnu', fullName: 'Bishnu Prasad Gautam', role: 'Principal' as const }

const proposed = (viewerActions: TwoPersonRequestState['viewerActions']): TwoPersonRequestState => ({
  status: 'proposed',
  proposedBy: kishor,
  proposedAt: '2026-12-17T04:15:00Z',
  decider: gita,
  viewerActions,
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

describe('TwoPersonRequest, for the decider', () => {
  it('shows the proposal and names both choices', () => {
    render(
      <TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} approveLabel="Approve NPR 350 off" decisionSummary="Aarav’s balance drops to NPR 5,950.">
        <p>Credit note CN-0019</p>
      </TwoPersonRequest>,
    )
    expect(screen.getByText('Credit note CN-0019')).toBeInTheDocument()
    expect(screen.getByText('Aarav’s balance drops to NPR 5,950.')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Decision' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn down' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve NPR 350 off' })).toBeInTheDocument()
  })

  it('approves through the consumer, which asks the server', async () => {
    const onApprove = vi.fn()
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} approveLabel="Approve 2 days" onApprove={onApprove} />)
    await userEvent.click(screen.getByRole('button', { name: 'Approve 2 days' }))
    expect(onApprove).toHaveBeenCalledOnce()
  })

  it('turns down only with a reason, and the keyboard can take it there and back', async () => {
    const user = userEvent.setup()
    const onDecline = vi.fn()
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} approveLabel="Approve" onDecline={onDecline} />)
    screen.getByRole('button', { name: 'Turn down' }).focus()
    await user.keyboard('{Enter}')
    const reason = await screen.findByRole('textbox', { name: 'Why turn it down' })
    expect(reason).toHaveFocus()
    expect(reason).toHaveAccessibleDescription('Kishor sees this.')
    const confirm = screen.getByRole('button', { name: 'Turn down request' })
    expect(confirm).toHaveAttribute('aria-disabled', 'true')
    expect(confirm).toHaveAccessibleDescription('Add a reason to turn it down.')
    await user.click(confirm)
    expect(onDecline).not.toHaveBeenCalled()
    await user.type(reason, '  Charged correctly  ')
    await user.click(screen.getByRole('button', { name: 'Turn down request' }))
    expect(onDecline).toHaveBeenCalledWith('Charged correctly')
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Why turn it down' }), { key: 'Escape' })
    expect(await screen.findByRole('button', { name: 'Turn down' })).toHaveFocus()
  })

  it('marks the pending action busy and holds the others', () => {
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} approveLabel="Approve" pending="approve" />)
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Turn down' })).toBeDisabled()
  })

  it('says what went wrong, as an alert', () => {
    render(<TwoPersonRequest request={proposed(['approve'])} viewer={asUser('u-gita')} approveLabel="Approve" error="Couldn’t approve just now. Nothing changed." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t approve just now. Nothing changed.')
  })
})

describe('TwoPersonRequest, waiting', () => {
  it('names the full name it waits for and offers nothing the server did not allow', () => {
    render(<TwoPersonRequest request={proposed([])} viewer={asUser('u-anjali')} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita Adhikari to decide.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('lets the proposer withdraw when the server says so', async () => {
    const onWithdraw = vi.fn()
    render(<TwoPersonRequest request={proposed(['withdraw'])} viewer={asUser('u-kishor')} approveLabel="Approve" onWithdraw={onWithdraw} />)
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(onWithdraw).toHaveBeenCalledOnce()
  })

  it('never shows approve to someone the server did not allow, even the named decider', () => {
    render(<TwoPersonRequest request={{ ...proposed(['withdraw']), proposedBy: gita }} approveLabel="Approve" />)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })
})

describe('TwoPersonRequest, decided', () => {
  it('records who approved, who asked, and when', () => {
    render(
      <TwoPersonRequest
        request={{ ...proposed(['approve']), status: 'approved', decidedBy: gita, decidedAt: '2026-12-18T05:40:00Z' }}
        approveLabel="Approve"
      />,
    )
    const group = screen.getByRole('group', { name: 'Decision' })
    expect(group).toHaveTextContent(/Approved by Gita Adhikari · Dec 18, \d/)
    expect(group).toHaveTextContent(/Asked by Kishor KC · Dec 17, \d/)
    expect(group).toHaveTextContent('Approved')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the reason a request was turned down', () => {
    render(
      <TwoPersonRequest
        request={{ ...proposed([]), status: 'declined', decidedBy: gita, decidedAt: '2026-12-18T05:40:00Z', reason: 'Charged correctly' }}
        approveLabel="Approve"
      />,
    )
    expect(screen.getByText('“Charged correctly”')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Turned down by Gita Adhikari')
  })

  it('records a withdrawal by the person the server names', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'withdrawn', decidedBy: kishor, decidedAt: '2026-12-18T05:40:00Z' }} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent(/Withdrawn by Kishor KC · Dec 18, \d/)
  })

  it('speaks Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<TwoPersonRequest request={proposed([])} approveLabel="स्वीकृत गर्नुहोस्" />)
    expect(screen.getByRole('group', { name: 'निर्णय' })).toHaveTextContent('Gita Adhikariको निर्णय कुर्दै।')
    render(<TwoPersonRequest request={{ ...proposed([]), decider: bishnu }} approveLabel="स्वीकृत गर्नुहोस्" />)
    expect(screen.getByText(/प्रधानाध्यापकको/)).toHaveTextContent('Bishnu Prasad Gautam, प्रधानाध्यापकको निर्णय कुर्दै।')
  })

  it('has no axe violations in any state', async () => {
    for (const request of [
      proposed(['approve', 'decline']),
      proposed(['withdraw']),
      { ...proposed([]), decider: bishnu },
      { ...proposed([]), status: 'approved' as const, decidedBy: gita, decidedAt: '2026-12-18T05:40:00Z' },
    ]) {
      for (const layout of ['panel', 'inline'] as const) {
        const { container, unmount } = render(<TwoPersonRequest request={request} viewer={asUser('u-gita')} layout={layout} approveLabel="Approve" />)
        expect(await axeViolations(container)).toEqual([])
        unmount()
      }
    }
  })
})

describe('TwoPersonRequest, as a region', () => {
  it('is a region named by the heading the page gives it, and no region without one', () => {
    const { rerender } = render(
      <>
        <h3 id="cn-h">A credit note waits for you</h3>
        <TwoPersonRequest request={proposed([])} approveLabel="Approve" labelledBy="cn-h" />
      </>,
    )
    expect(screen.getByRole('region', { name: 'A credit note waits for you' })).toBeInTheDocument()
    rerender(<TwoPersonRequest request={proposed([])} approveLabel="Approve" />)
    expect(screen.queryByRole('region')).toBeNull()
  })
})

describe('TwoPersonRequest, who the waiting line names', () => {
  it('gives the full name and the role the server sends', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), proposedBy: { firstName: 'Anjali', fullName: 'Anjali Tamang' }, decider: bishnu }} approveLabel="Approve 2 days" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Bishnu Prasad Gautam, the principal, to decide.')
  })

  it('leaves the role out when the server sends none, or one it has no word for', () => {
    const { rerender } = render(<TwoPersonRequest request={proposed([])} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita Adhikari to decide.')
    rerender(<TwoPersonRequest request={{ ...proposed([]), decider: { ...gita, role: 'Nurse' } }} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita Adhikari to decide.')
  })

  it('takes the flow’s own waiting line', () => {
    render(<TwoPersonRequest request={proposed(['withdraw'])} viewer={asUser('u-kishor')} approveLabel="Approve" waitingSummary="You proposed it today at 10:12 AM." />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('You proposed it today at 10:12 AM.')
    expect(screen.queryByText(/Waiting for/)).toBeNull()
  })
})

describe('TwoPersonRequest, per-flow words and buttons', () => {
  it('draws Finance’s statement: approve first, filled, then a plain Decline', async () => {
    const onDecline = vi.fn()
    render(
      <TwoPersonRequest
        request={proposed(['approve', 'decline'])}
        viewer={asUser('u-gita')}
        layout="inline"
        approveLabel="Approve NPR 350 off"
        declineLabel="Decline"
        declineConfirmLabel="Decline credit note"
        reasonLabel="Why decline it"
        onDecline={onDecline}
      />,
    )
    const [first, second] = screen.getAllByRole('button')
    expect(first).toHaveAccessibleName('Approve NPR 350 off')
    expect(first.className).toContain('bg-tint')
    expect(second).toHaveAccessibleName('Decline')
    expect(second.className).toContain('text-tint')
    expect(second.className).not.toContain('bg-background-tertiary')
    await userEvent.click(second)
    await userEvent.type(await screen.findByRole('textbox', { name: 'Why decline it' }), 'Discount starts in Magh')
    await userEvent.click(screen.getByRole('button', { name: 'Decline credit note' }))
    expect(onDecline).toHaveBeenCalledWith('Discount starts in Magh')
  })

  it('draws People’s decide-leave: gray Turn down, then the wider approve', () => {
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} approveLabel="Approve 2 days" />)
    const [first, second] = screen.getAllByRole('button')
    expect(first).toHaveAccessibleName('Turn down')
    expect(first.className).toContain('bg-background-tertiary')
    expect(second).toHaveAccessibleName('Approve 2 days')
  })

  it('drops the check symbol for a mark change, and keeps a plain Decline with a note', () => {
    const { container } = render(
      <TwoPersonRequest request={proposed(['approve', 'decline'])} viewer={asUser('u-gita')} layout="inline" approveLabel="Approve 46" approveIcon={false} declineLabel="Decline with a note" />,
    )
    expect(screen.getByRole('button', { name: 'Approve 46' }).querySelector('svg')).toBeNull()
    expect(screen.getByRole('button', { name: 'Decline with a note' })).toBeInTheDocument()
    expect(container.querySelectorAll('svg')).toHaveLength(0)
  })

  it('draws the statement’s plain Withdraw by default, and takes another word and red text', () => {
    const { rerender } = render(<TwoPersonRequest request={proposed(['withdraw'])} viewer={asUser('u-kishor')} layout="inline" approveLabel="Approve" />)
    expect(screen.getByRole('button', { name: 'Withdraw' }).className).toContain('text-tint')
    rerender(<TwoPersonRequest request={proposed(['withdraw'])} viewer={asUser('u-kishor')} approveLabel="Approve" withdrawLabel="Cancel the ask" withdrawStyle="danger-text" />)
    expect(screen.getByRole('button', { name: 'Cancel the ask' }).className).toContain('text-state-danger-fg')
  })
})

describe('TwoPersonRequest, never to the proposer', () => {
  it('shows no approve or decline to the proposer, even when the actions claim them', () => {
    render(<TwoPersonRequest request={proposed(['approve', 'decline', 'withdraw'])} viewer={asUser('u-kishor')} approveLabel="Approve" />)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Turn down' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
  })

  it('trusts the server’s flag over a missing id', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve', 'decline']), proposedBy: { firstName: 'Kishor', fullName: 'Kishor KC' }, viewerIsProposer: true }} approveLabel="Approve" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('takes either signal that the viewer proposed it, when the two disagree', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve']), viewerIsProposer: false }} viewer={asUser('u-kishor')} approveLabel="Approve" />)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })

  it('shows nothing to decide when it cannot tell who is looking', () => {
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} approveLabel="Approve" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita Adhikari to decide.')
  })

  it('lets a decider the server cleared decide by flag alone', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve']), viewerIsProposer: false }} approveLabel="Approve" />)
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
  })

  it('shows no approve or decline to the proposer whose id comes back in other letter case', () => {
    render(
      <TwoPersonRequest
        request={{ ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { ...kishor, id: 'u-kishor' } }}
        viewer={{ id: 'U-KISHOR', idSpace: 'user' }}
        approveLabel="Approve"
        declineLabel="Decline"
      />,
    )
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
  })

  it('shows nothing to decide when the ids come from different spaces', () => {
    render(
      <TwoPersonRequest
        request={{ ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { ...kishor, id: 's-kishor', idSpace: 'staff' } }}
        viewer={asUser('u-kishor')}
        approveLabel="Approve"
      />,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('hides approve and decline when the server says the viewer proposed it, whatever the ids say', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve', 'decline']), viewerIsProposer: true }} viewer={asUser('u-gita')} approveLabel="Approve" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('resolveViewerIsProposer', () => {
  const r = proposed([])

  it('compares ids of one space, trimmed and in any letter case', () => {
    expect(resolveViewerIsProposer(r, asUser('u-kishor'))).toBe(true)
    expect(resolveViewerIsProposer(r, asUser('U-KISHOR'))).toBe(true)
    expect(resolveViewerIsProposer(r, asUser('  u-Kishor \n'))).toBe(true)
    expect(resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, id: ' U-KISHOR ' } }, asUser('u-kishor'))).toBe(true)
    expect(resolveViewerIsProposer(r, asUser('u-gita'))).toBe(false)
  })

  it('compares ids after NFKC, dropping format characters, in any case', () => {
    const as = (proposer: string, viewer: string) => resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, id: proposer } }, asUser(viewer))
    expect(as('u-kishor', 'u-ki\u200Bshor')).toBe(true)
    expect(as('u-ki\u200Cs\u200Dhor', 'u-kishor')).toBe(true)
    expect(as('u-jos\u00E9', 'u-jose\u0301')).toBe(true)
    expect(as('ukishor', '\uFF35\uFF2B\uFF29\uFF33\uFF28\uFF2F\uFF32')).toBe(true)
    expect(as('u-kishor', '\uFEFFu-kishor')).toBe(true)
    expect(as('u-kishor', '\u200Fu-kishor\u200E')).toBe(true)
    expect(as('u-kishor', 'u-ki\u00ADshor')).toBe(true)
    expect(as('u-strau\u00DF', 'U-STRAUSS')).toBe(true)
    expect(as('u-kishor', 'u-ki\u200Bshar')).toBe(false)
  })

  it('fails closed on an id that is only format characters', () => {
    expect(resolveViewerIsProposer(r, asUser('\u200B\uFEFF\u200F\u00AD'))).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, id: '\u200B \u200D' } }, asUser('u-gita'))).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: false, proposedBy: { ...kishor, id: '\uFEFF' } }, asUser('\uFEFF'))).toBe(false)
  })

  it('never compares ids from different spaces', () => {
    expect(resolveViewerIsProposer(r, { id: 'u-kishor', idSpace: 'staff' })).toBeUndefined()
    expect(resolveViewerIsProposer(r, { id: 'u-gita', idSpace: 'staff' })).toBeUndefined()
    expect(resolveViewerIsProposer(r, { id: 'u-gita', idSpace: 'cognito-sub' })).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, idSpace: undefined } }, asUser('u-gita'))).toBeUndefined()
    expect(resolveViewerIsProposer(r, { id: 'u-gita', idSpace: 'email' as never })).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, idSpace: 'email' as never } }, { id: 'u-gita', idSpace: 'email' as never })).toBeUndefined()
  })

  it('can’t tell when only one id is present', () => {
    expect(resolveViewerIsProposer(r, null)).toBeUndefined()
    expect(resolveViewerIsProposer(r, undefined)).toBeUndefined()
    expect(resolveViewerIsProposer(r, asUser('   '))).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { firstName: 'Kishor', fullName: 'Kishor KC' } }, asUser('u-gita'))).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { ...kishor, id: ' ' } }, asUser('u-gita'))).toBeUndefined()
  })

  it('takes the server’s true over any ids', () => {
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: true }, asUser('u-gita'))).toBe(true)
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: true }, null)).toBe(true)
  })

  it('takes the server’s false unless the ids say otherwise', () => {
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: false }, null)).toBe(false)
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: false }, asUser('u-gita'))).toBe(false)
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: false }, { id: 'u-kishor', idSpace: 'staff' })).toBe(false)
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: false }, asUser('U-KISHOR'))).toBeUndefined()
  })
})

describe('TwoPersonRequest, what each viewer sees', () => {
  const cases: { name: string; request: TwoPersonRequestState; viewer?: RequestPersonId | null; decides: boolean; withdraws: boolean }[] = [
    { name: 'the decider, ids of one space', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('u-gita'), decides: true, withdraws: false },
    { name: 'the decider cleared by the server', request: { ...proposed(['approve', 'decline', 'withdraw']), viewerIsProposer: false }, decides: true, withdraws: false },
    { name: 'the proposer, same id', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('u-kishor'), decides: false, withdraws: true },
    { name: 'the proposer, other case', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('U-KISHOR'), decides: false, withdraws: true },
    { name: 'the proposer, padded id', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser(' u-kishor '), decides: false, withdraws: true },
    { name: 'the proposer, zero-width space inside', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('u-ki\u200Bshor'), decides: false, withdraws: true },
    { name: 'the proposer, NFD against NFC', request: { ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { ...kishor, id: 'u-jos\u00E9' } }, viewer: asUser('u-jose\u0301'), decides: false, withdraws: true },
    { name: 'the proposer, full-width letters', request: { ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { ...kishor, id: 'ukishor' } }, viewer: asUser('\uFF35\uFF2B\uFF29\uFF33\uFF28\uFF2F\uFF32'), decides: false, withdraws: true },
    { name: 'the proposer, BOM first', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('\uFEFFu-kishor'), decides: false, withdraws: true },
    { name: 'the proposer, RTL mark', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('\u200Fu-kishor'), decides: false, withdraws: true },
    { name: 'the proposer, soft hyphen', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('u-kis\u00ADhor'), decides: false, withdraws: true },
    { name: 'a viewer whose id is only format characters', request: proposed(['approve', 'decline', 'withdraw']), viewer: asUser('\u200B\uFEFF\u200F'), decides: false, withdraws: false },
    { name: 'a proposer whose id is only format characters', request: { ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { ...kishor, id: '\u00AD\u200D' } }, viewer: asUser('u-gita'), decides: false, withdraws: false },
    { name: 'the proposer by the server’s word', request: { ...proposed(['approve', 'decline', 'withdraw']), viewerIsProposer: true }, viewer: asUser('u-gita'), decides: false, withdraws: true },
    { name: 'a viewer in another id space', request: proposed(['approve', 'decline', 'withdraw']), viewer: { id: 's-gita', idSpace: 'staff' }, decides: false, withdraws: false },
    { name: 'a viewer with no id', request: proposed(['approve', 'decline', 'withdraw']), viewer: null, decides: false, withdraws: false },
    { name: 'a proposer with no id', request: { ...proposed(['approve', 'decline', 'withdraw']), proposedBy: { firstName: 'Kishor', fullName: 'Kishor KC' } }, viewer: asUser('u-gita'), decides: false, withdraws: false },
    { name: 'the server and the ids disagree', request: { ...proposed(['approve', 'decline', 'withdraw']), viewerIsProposer: false }, viewer: asUser('u-kishor'), decides: false, withdraws: false },
  ]

  for (const c of cases) {
    it(`${c.name}: ${c.decides ? 'approve and decline' : 'no approve or decline'}, ${c.withdraws ? 'withdraw' : 'no withdraw'}`, () => {
      render(<TwoPersonRequest request={c.request} viewer={c.viewer} approveLabel="Approve" />)
      expect(screen.queryByRole('button', { name: 'Approve' }) !== null).toBe(c.decides)
      expect(screen.queryByRole('button', { name: 'Turn down' }) !== null).toBe(c.decides)
      expect(screen.queryByRole('button', { name: 'Withdraw' }) !== null).toBe(c.withdraws)
    })
  }
})

describe('TwoPersonRequest, decided without a name or time', () => {
  it('names no one and leaves no trailing dot when decidedBy is missing', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'approved', decidedAt: '2026-12-18T05:40:00Z' }} viewer={asUser('u-gita')} approveLabel="Approve" />)
    const group = screen.getByRole('group', { name: 'Decision' })
    expect(group).toHaveTextContent(/Approved Dec 18, \d/)
    expect(group).not.toHaveTextContent('Gita')
    expect(group).not.toHaveTextContent('Approved by')
  })

  it('never falls back to the decider or the viewer', () => {
    for (const status of ['approved', 'declined', 'withdrawn'] as const) {
      const { unmount } = render(<TwoPersonRequest request={{ ...proposed([]), status }} viewer={asUser('u-gita')} approveLabel="Approve" />)
      const group = screen.getByRole('group', { name: 'Decision' })
      expect(group).not.toHaveTextContent('Gita')
      expect(group.textContent).not.toMatch(/(Approved|Turned down|Withdrawn) by/)
      expect(group.querySelectorAll('p')).toHaveLength(1)
      expect(group).toHaveTextContent(/Asked by Kishor KC · Dec 17, \d/)
      unmount()
    }
  })

  it('drops the dot when there is a name and no time', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'declined', decidedBy: gita }} viewer={asUser('u-gita')} approveLabel="Approve" />)
    const line = screen.getByText(/Turned down by/)
    expect(line).toHaveTextContent('Turned down by Gita Adhikari')
    expect(line.textContent).not.toContain('·')
  })
})

describe('TwoPersonProposeBar', () => {
  it('says who it goes to and sends the ask', async () => {
    const onPropose = vi.fn()
    render(<TwoPersonProposeBar decider={gita} kind="gray" label="Ask Gita to approve NPR 350 off…" onPropose={onPropose} />)
    expect(screen.getByText(/Goes to/)).toHaveTextContent('Goes to Gita Adhikari. Nothing changes until Gita approves.')
    const button = screen.getByRole('button', { name: 'Ask Gita to approve NPR 350 off…' })
    expect(button.className).toContain('bg-background-tertiary')
    await userEvent.click(button)
    expect(onPropose).toHaveBeenCalledOnce()
  })

  it('draws the filled button for a payment plan', () => {
    render(<TwoPersonProposeBar decider={gita} kind="filled" label="Send to Gita Adhikari to approve" onPropose={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Send to Gita Adhikari to approve' }).className).toContain('bg-tint')
  })

  it('stays focusable and says why when it cannot send yet', async () => {
    const onPropose = vi.fn()
    render(<TwoPersonProposeBar decider={gita} kind="filled" label="Ask for leave" blockedReason="Pick a leave and a day" onPropose={onPropose} />)
    const button = screen.getByRole('button', { name: 'Ask for leave' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Pick a leave and a day')
    await userEvent.click(button)
    expect(onPropose).not.toHaveBeenCalled()
  })
})

describe('TwoPersonRequestBadge', () => {
  it('pairs every status with a word', () => {
    const { rerender } = render(<TwoPersonRequestBadge status="proposed" />)
    expect(screen.getByText('Waiting')).toBeInTheDocument()
    rerender(<TwoPersonRequestBadge status="declined" />)
    expect(screen.getByText('Turned down')).toBeInTheDocument()
  })
})

describe('two-person request strings', () => {
  it('exist in English and Nepali', () => {
    const res = I18N_RESOURCES as Record<string, Record<string, Record<string, Record<string, unknown>>>>
    const keys = (o: Record<string, unknown>, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys(res.ne.common.twoPerson).sort()).toEqual(keys(res.en.common.twoPerson).sort())
  })
})
