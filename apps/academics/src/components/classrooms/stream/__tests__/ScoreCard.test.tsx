import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ScoreCard, type ScoreCardProps } from '../ScoreCard'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

const card = { assignmentId: 't1', name: 'Ratios quiz', possible: 20, at: '2027-02-09T14:20:00Z', scores: [18, 9], total: 2, missing: [], average: 13.5 }
const onShare = vi.fn()
const page = (props: Partial<ScoreCardProps>) =>
  render(<ScoreCard sectionId="s1" card={card} time="2:20 PM" author="Claire Greene" course="Math" sectionName="Grade 8 B" passing={12} own online onShare={onShare} share={{ kind: 'staff' }} {...props} />)
const share = () => screen.queryByRole('button', { name: /scores\.(share|stop|retry)/ })

describe('a score card on the class stream', () => {
  it('lets the class’s own teacher share', () => {
    page({})
    fireEvent.click(share()!)
    expect(onShare).toHaveBeenCalledWith(true)
  })

  it('tells anyone else who can see the scores and offers no button', () => {
    page({ own: false, teacherName: 'Claire Greene' })
    expect(share()).not.toBeInTheDocument()
    expect(screen.getByText(/scores\.onlyStaffUntil/)).toBeInTheDocument()
  })

  it('retries a failed stop as a stop', () => {
    onShare.mockClear()
    page({ share: { kind: 'shared', failed: true } })
    fireEvent.click(share()!)
    expect(onShare).toHaveBeenCalledWith(false)
  })

  it('leaves the whole foot’s sharing out while sharing is off', () => {
    page({ share: undefined })
    expect(share()).not.toBeInTheDocument()
    expect(screen.queryByText(/scores\.(only|shared)/)).not.toBeInTheDocument()
  })

  it('has nothing to press offline', () => {
    page({ online: false })
    expect(share()).not.toBeInTheDocument()
  })
})
