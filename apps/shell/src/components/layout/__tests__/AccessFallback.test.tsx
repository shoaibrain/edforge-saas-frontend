import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { AccessFallback } from '../AccessFallback'

const shell = { profileLoadFailed: false, retryProfileLoad: vi.fn() }
const store = vi.hoisted(() => ({ role: null as string | null }))

vi.mock('../../../lib/shell-context', () => ({ useShell: () => shell }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { assignments: store.role ? { s1: store.role } : {} } }),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 's1' }) }))

afterEach(() => {
  cleanup()
  shell.profileLoadFailed = false
  shell.retryProfileLoad.mockReset()
  store.role = null
})

describe('AccessFallback', () => {
  it('names the area, who can grant it and one way back when the gate refused', () => {
    render(<AccessFallback area="finance" />)
    expect(screen.getByRole('heading', { name: 'accessDenied.finance' })).toBeInTheDocument()
    expect(screen.getByText('accessDenied.who')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Today/ })).toHaveAttribute('href', '/home')
  })

  it('sends a parent back to the family portal', () => {
    store.role = 'Parent'
    render(<AccessFallback area="people" />)
    expect(screen.getByRole('link', { name: /accessDenied.backFamilyPortal/ })).toHaveAttribute('href', '/parent-portal')
  })

  it('offers a retry, not no-access, when the profile failed to load', () => {
    shell.profileLoadFailed = true
    render(<AccessFallback area="academics" />)
    expect(screen.queryByRole('heading', { name: 'accessDenied.academics' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'profileLoad.title' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /profileLoad.retry/ }))
    expect(shell.retryProfileLoad).toHaveBeenCalledTimes(1)
  })
})
