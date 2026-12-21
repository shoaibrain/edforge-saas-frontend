import { beforeAll, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import TwoPersonRequestDevPage from '../index'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const cards = (title: string) => screen.getAllByRole('heading', { level: 3, name: title }).map((h) => within(h.parentElement as HTMLElement))

describe('two-person request dev page', () => {
  it('offers the decider approve and decline, and the proposer only Withdraw, even with their id in other letter case', () => {
    render(<TwoPersonRequestDevPage />)
    const decider = cards('A credit note waits for you')[0]
    expect(decider.getByRole('button', { name: 'Approve NPR 350 off' })).toBeInTheDocument()
    expect(decider.getByRole('button', { name: 'Decline' })).toBeInTheDocument()

    const [proposer, onlooker] = cards('Credit note waits for Gita Adhikari')
    expect(proposer.queryByRole('button', { name: 'Approve NPR 350 off' })).toBeNull()
    expect(proposer.queryByRole('button', { name: 'Decline' })).toBeNull()
    expect(proposer.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
    expect(onlooker.queryByRole('button')).toBeNull()
  })

  it('takes who asked for a refund as a user id, and a leave as a staff id', () => {
    render(<TwoPersonRequestDevPage />)
    expect(cards('A refund waits for you')[0].getByRole('button', { name: 'Approve NPR 2,000 refund' })).toBeInTheDocument()
    const asker = cards('Refund waits for Gita Adhikari')[0]
    expect(asker.queryByRole('button', { name: 'Approve NPR 2,000 refund' })).toBeNull()
    expect(asker.queryByRole('button', { name: 'Decline' })).toBeNull()
    expect(asker.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()

    const [principal, other, withError] = cards('Leave request')
    expect(principal.getByRole('button', { name: 'Approve 2 days' })).toBeInTheDocument()
    expect(other.queryByRole('button')).toBeNull()
    expect(withError.getByRole('button', { name: 'Approve 2 days' })).toBeInTheDocument()
  })
})
