import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { axeViolations } from '../../../__tests__/axe'
import {
  TwoPersonProposeBar,
  TwoPersonRequest,
  TwoPersonRequestBadge,
  type TwoPersonRequestState,
} from '../TwoPersonRequest'

const kishor = { firstName: 'Kishor', fullName: 'Kishor KC' }
const gita = { firstName: 'Gita', fullName: 'Gita Adhikari' }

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
      <TwoPersonRequest request={proposed(['approve', 'decline'])} approveLabel="Approve NPR 350 off" decisionSummary="Aarav’s balance drops to NPR 5,950.">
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
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} approveLabel="Approve 2 days" onApprove={onApprove} />)
    await userEvent.click(screen.getByRole('button', { name: 'Approve 2 days' }))
    expect(onApprove).toHaveBeenCalledOnce()
  })

  it('turns down only with a reason, and the keyboard can take it there and back', async () => {
    const user = userEvent.setup()
    const onDecline = vi.fn()
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} approveLabel="Approve" onDecline={onDecline} />)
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
    render(<TwoPersonRequest request={proposed(['approve', 'decline'])} approveLabel="Approve" pending="approve" />)
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Turn down' })).toBeDisabled()
  })

  it('says what went wrong, as an alert', () => {
    render(<TwoPersonRequest request={proposed(['approve'])} approveLabel="Approve" error="Couldn’t approve just now. Nothing changed." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t approve just now. Nothing changed.')
  })
})

describe('TwoPersonRequest, waiting', () => {
  it('names the first name it waits for and offers nothing the server did not allow', () => {
    render(<TwoPersonRequest request={proposed([])} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Waiting for Gita to decide.')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('lets the proposer withdraw when the server says so', async () => {
    const onWithdraw = vi.fn()
    render(<TwoPersonRequest request={proposed(['withdraw'])} approveLabel="Approve" onWithdraw={onWithdraw} />)
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw request' }))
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

  it('records a withdrawal by the proposer', () => {
    render(<TwoPersonRequest request={{ ...proposed([]), status: 'withdrawn', decidedAt: '2026-12-18T05:40:00Z' }} approveLabel="Approve" />)
    expect(screen.getByRole('group', { name: 'Decision' })).toHaveTextContent('Withdrawn by Kishor KC')
  })

  it('speaks Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<TwoPersonRequest request={proposed([])} approveLabel="स्वीकृत गर्नुहोस्" />)
    expect(screen.getByRole('group', { name: 'निर्णय' })).toHaveTextContent('Gitaको निर्णय कुर्दै।')
  })

  it('has no axe violations in any state', async () => {
    for (const request of [
      proposed(['approve', 'decline']),
      proposed(['withdraw']),
      { ...proposed([]), status: 'approved' as const, decidedBy: gita, decidedAt: '2026-12-18T05:40:00Z' },
    ]) {
      const { container, unmount } = render(<TwoPersonRequest request={request} approveLabel="Approve" />)
      expect(await axeViolations(container)).toEqual([])
      unmount()
    }
  })
})

describe('TwoPersonProposeBar', () => {
  it('says who it goes to and sends the ask', async () => {
    const onPropose = vi.fn()
    render(<TwoPersonProposeBar decider={gita} label="Ask Gita to approve NPR 350 off…" onPropose={onPropose} />)
    expect(screen.getByText(/Goes to/)).toHaveTextContent('Goes to Gita Adhikari. Nothing changes until Gita approves.')
    await userEvent.click(screen.getByRole('button', { name: 'Ask Gita to approve NPR 350 off…' }))
    expect(onPropose).toHaveBeenCalledOnce()
  })

  it('stays focusable and says why when it cannot send yet', async () => {
    const onPropose = vi.fn()
    render(<TwoPersonProposeBar decider={gita} label="Ask for leave" blockedReason="Pick a leave and a day" onPropose={onPropose} />)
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
