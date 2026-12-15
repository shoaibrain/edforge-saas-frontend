import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PresenceDot, isPresenceOnline, presenceBandOf } from '../PresenceDot'

describe('PresenceDot', () => {
  it('renders a green dot only when online is true and muted grey otherwise', () => {
    const { rerender } = render(<PresenceDot online label="Online now" />)
    expect(screen.getByText('Online now')).toBeInTheDocument()
    const onlineDot = screen.getByText('Online now').previousElementSibling!
    expect(onlineDot.className).toContain('state-success-border')

    rerender(<PresenceDot online={false} label="This week" />)
    const offlineDot = screen.getByText('This week').previousElementSibling!
    expect(offlineDot.className).toContain('text-tertiary')
  })

  it('detects online status within 3 minutes and computes bands', () => {
    const now = Date.parse('2026-12-15T10:00:00.000Z')
    expect(isPresenceOnline('2026-12-15T09:58:00.000Z', now)).toBe(true)
    expect(isPresenceOnline('2026-12-15T09:55:00.000Z', now)).toBe(false)
    expect(presenceBandOf({ lastSeenAt: '2026-12-15T08:00:00.000Z' }, now)).toBe('today')
    expect(presenceBandOf({ lastSeenAt: '2026-12-12T08:00:00.000Z' }, now)).toBe('week')
    expect(presenceBandOf({ band: 'never' }, now)).toBe('never')
  })
})
