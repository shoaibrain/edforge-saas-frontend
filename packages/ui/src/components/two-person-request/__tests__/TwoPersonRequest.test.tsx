import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { axeViolations } from '../../../__tests__/axe'
import { resolveViewerIsProposer } from '../adapters'
import {
  TwoPersonProposeBar,
  TwoPersonRequest,
  TwoPersonRequestBadge,
  type TwoPersonRequestState,
} from '../TwoPersonRequest'

const kishor = { id: 'u-kishor', firstName: 'Kishor', fullName: 'Kishor KC', role: 'Accountant' as const }
const gita = { id: 'u-gita', firstName: 'Gita', fullName: 'Gita Adhikari' }
const bishnu = { id: 'u-bishnu', firstName: 'Bishnu', fullName: 'Bishnu Prasad Gautam', role: 'Principal' as const }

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
  await i18n.changeLanguage('en')
})

describe('TwoPersonRequest, for the decider', () => {
  it('shows the proposal and names both choices', () => {
    render(
      <TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" approveLabel="Approve NPR 350 off" decisionSummary="Aarav’s balance drops to NPR 5,950.">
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
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" approveLabel="Approve 2 days" onApprove={onApprove} />)
    await userEvent.click(screen.getByRole('button', { name: 'Approve 2 days' }))
    expect(onApprove).toHaveBeenCalledOnce()
  })

  it('turns down only with a reason, and the keyboard can take it there and back', async () => {
    const user = userEvent.setup()
    const onDecline = vi.fn()
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" approveLabel="Approve" onDecline={onDecline} />)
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
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" approveLabel="Approve" pending="approve" />)
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Turn down' })).toBeDisabled()
  })

  it('says what went wrong, as an alert', () => {
    render(<TwoPersonRequest request={proposed(['approve'])} viewerId="u-gita" approveLabel="Approve" error="Couldn’t approve just now. Nothing changed." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t approve just now. Nothing changed.')
  })
})

describe('TwoPersonRequest, waiting', () => {
  it('names the full name it waits for and offers nothing the server did not allow', () => {
    render(<TwoPersonRequest request={proposed([])} viewerId="u-anjali" approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita Adhikari to decide.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('lets the proposer withdraw when the server says so', async () => {
    const onWithdraw = vi.fn()
    render(<TwoPersonRequest request={proposed(['withdraw'])} viewerId="u-kishor" approveLabel="Approve" onWithdraw={onWithdraw} />)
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
        const { container, unmount } = render(<TwoPersonRequest request={request} viewerId="u-gita" layout={layout} approveLabel="Approve" />)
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
    render(<TwoPersonRequest request={proposed(['withdraw'])} viewerId="u-kishor" approveLabel="Approve" waitingSummary="You proposed it today at 10:12 AM." />)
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
        viewerId="u-gita"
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
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" approveLabel="Approve 2 days" />)
    const [first, second] = screen.getAllByRole('button')
    expect(first).toHaveAccessibleName('Turn down')
    expect(first.className).toContain('bg-background-tertiary')
    expect(second).toHaveAccessibleName('Approve 2 days')
  })

  it('drops the check symbol for a mark change, and keeps a plain Decline with a note', () => {
    const { container } = render(
      <TwoPersonRequest request={proposed(['approve', 'decline'])} viewerId="u-gita" layout="inline" approveLabel="Approve 46" approveIcon={false} declineLabel="Decline with a note" />,
    )
    expect(screen.getByRole('button', { name: 'Approve 46' }).querySelector('svg')).toBeNull()
    expect(screen.getByRole('button', { name: 'Decline with a note' })).toBeInTheDocument()
    expect(container.querySelectorAll('svg')).toHaveLength(0)
  })

  it('draws the statement’s plain Withdraw by default, and takes another word and red text', () => {
    const { rerender } = render(<TwoPersonRequest request={proposed(['withdraw'])} viewerId="u-kishor" layout="inline" approveLabel="Approve" />)
    expect(screen.getByRole('button', { name: 'Withdraw' }).className).toContain('text-tint')
    rerender(<TwoPersonRequest request={proposed(['withdraw'])} viewerId="u-kishor" approveLabel="Approve" withdrawLabel="Cancel the ask" withdrawStyle="danger-text" />)
    expect(screen.getByRole('button', { name: 'Cancel the ask' }).className).toContain('text-state-danger-fg')
  })
})

describe('TwoPersonRequest, never to the proposer', () => {
  it('shows no approve or decline to the proposer, even when the actions claim them', () => {
    render(<TwoPersonRequest request={proposed(['approve', 'decline', 'withdraw'])} viewerId="u-kishor" approveLabel="Approve" />)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Turn down' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
  })

  it('trusts the server’s flag over a missing id', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve', 'decline']), proposedBy: { firstName: 'Kishor', fullName: 'Kishor KC' }, viewerIsProposer: true }} approveLabel="Approve" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('takes either signal that the viewer proposed it, when the two disagree', () => {
    render(<TwoPersonRequest request={{ ...proposed(['approve']), viewerIsProposer: false }} viewerId="u-kishor" approveLabel="Approve" />)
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

  it('resolves the proposer from server identity only', () => {
    const r = proposed([])
    expect(resolveViewerIsProposer(r, 'u-kishor')).toBe(true)
    expect(resolveViewerIsProposer(r, 'u-gita')).toBe(false)
    expect(resolveViewerIsProposer(r, null)).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, proposedBy: { firstName: 'Kishor', fullName: 'Kishor KC' } }, 'u-kishor')).toBeUndefined()
    expect(resolveViewerIsProposer({ ...r, viewerIsProposer: true }, 'u-gita')).toBe(true)
  })
})

describe('TwoPersonRequest, decided without a name or time', () => {
  it('names no one and leaves no trailing dot when decidedBy is missing', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'approved', decidedAt: '2026-12-18T05:40:00Z' }} viewerId="u-gita" approveLabel="Approve" />)
    const group = screen.getByRole('group', { name: 'Decision' })
    expect(group).toHaveTextContent(/Approved Dec 18, \d/)
    expect(group).not.toHaveTextContent('Gita')
    expect(group).not.toHaveTextContent('Approved by')
  })

  it('never falls back to the decider or the viewer', () => {
    for (const status of ['approved', 'declined', 'withdrawn'] as const) {
      const { unmount } = render(<TwoPersonRequest request={{ ...proposed([]), status }} viewerId="u-gita" approveLabel="Approve" />)
      const group = screen.getByRole('group', { name: 'Decision' })
      expect(group).not.toHaveTextContent('Gita')
      expect(group.textContent).not.toMatch(/(Approved|Turned down|Withdrawn) by/)
      expect(group.querySelectorAll('p')).toHaveLength(1)
      expect(group).toHaveTextContent(/Asked by Kishor KC · Dec 17, \d/)
      unmount()
    }
  })

  it('drops the dot when there is a name and no time', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'declined', decidedBy: gita }} viewerId="u-gita" approveLabel="Approve" />)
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
