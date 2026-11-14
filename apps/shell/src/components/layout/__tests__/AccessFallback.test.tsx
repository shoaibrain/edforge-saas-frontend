import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { AccessFallback } from '../AccessFallback'

const shell = { profileLoadFailed: false, retryProfileLoad: vi.fn() }

vi.mock('../../../lib/shell-context', () => ({ useShell: () => shell }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../AccessDenied', () => ({ AccessDenied: () => <h1>Access Denied</h1> }))

afterEach(() => {
  cleanup()
  shell.profileLoadFailed = false
  shell.retryProfileLoad.mockReset()
})

describe('AccessFallback', () => {
  it('shows Access Denied when the profile loaded and the gate refused', () => {
    render(<AccessFallback />)
    expect(screen.getByRole('heading', { name: 'Access Denied' })).toBeInTheDocument()
  })

  it('offers a retry, not Access Denied, when the profile failed to load', () => {
    shell.profileLoadFailed = true
    render(<AccessFallback />)
    expect(screen.queryByRole('heading', { name: 'Access Denied' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'profileLoad.title' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /profileLoad.retry/ }))
    expect(shell.retryProfileLoad).toHaveBeenCalledTimes(1)
  })
})
