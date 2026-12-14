/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PhoneInstallBanner, resetInstallBannerForTests } from '../PhoneInstallBanner'

const m = vi.hoisted(() => ({
  way: 'prompt' as 'prompt' | 'ios' | null,
  install: vi.fn(async () => 'accepted' as const),
}))

vi.mock('../../../hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({ way: m.way, install: m.install }),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string) => k.replace(/^(nav|common):/, ''),
    i18n: { language: 'en' },
  }),
}))

describe('PhoneInstallBanner', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetInstallBannerForTests()
    m.way = 'prompt'
    m.install.mockClear()
  })

  afterEach(() => {
    window.localStorage.clear()
    resetInstallBannerForTests()
  })

  it('stays hidden on the first visit and records visit 1', () => {
    render(<PhoneInstallBanner />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('edforge:pwa-install-visits')).toBe('1')
  })

  it('shows on the second visit for Android/Chrome prompt and calls install()', () => {
    window.localStorage.setItem('edforge:pwa-install-visits', '1')
    render(<PhoneInstallBanner />)

    expect(screen.getByRole('complementary')).toBeInTheDocument()
    const installBtn = screen.getByRole('button', { name: 'accountSheet.install.row' })
    fireEvent.click(installBtn)
    expect(m.install).toHaveBeenCalledTimes(1)
  })

  it('hides forever once dismissed', () => {
    window.localStorage.setItem('edforge:pwa-install-visits', '1')
    const { unmount } = render(<PhoneInstallBanner />)

    fireEvent.click(screen.getByRole('button', { name: 'close' }))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('edforge:pwa-install-dismissed')).toBe('1')
    unmount()

    resetInstallBannerForTests()
    render(<PhoneInstallBanner />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('stays hidden when standalone or unsupported (way === null)', () => {
    window.localStorage.setItem('edforge:pwa-install-visits', '3')
    m.way = null
    render(<PhoneInstallBanner />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('renders iOS Safari instructions when way === ios', () => {
    window.localStorage.setItem('edforge:pwa-install-visits', '1')
    m.way = 'ios'
    render(<PhoneInstallBanner />)

    expect(screen.getByText('accountSheet.install.iosTitle')).toBeInTheDocument()
    expect(screen.getByText('accountSheet.install.iosShare')).toBeInTheDocument()
    expect(screen.getByText('accountSheet.install.iosAdd')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'accountSheet.install.row' })).not.toBeInTheDocument()
  })
})
