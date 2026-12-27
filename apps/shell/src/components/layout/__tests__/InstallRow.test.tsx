/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { InstallRow } from '../InstallRow'
import { resetInstallAskForTests } from '../../../lib/install-ask'
import type * as Ui from '@edforge/ui'

const m = vi.hoisted(() => ({
  way: 'prompt' as 'prompt' | 'ios' | null,
  phone: true,
  tablet: false,
  install: vi.fn(async () => 'accepted' as const),
}))

vi.mock('../../../hooks/useInstallPrompt', () => ({ useInstallPrompt: () => ({ way: m.way, install: m.install }) }))
vi.mock('../../../hooks/useTouchWide', () => ({ useTouchWide: () => m.tablet }))
vi.mock('../../../lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchool: { name: 'Alder Ridge School' } }) }))
vi.mock('sonner', () => ({ toast: vi.fn() }))
vi.mock('@edforge/ui', async () => ({
  ...(await vi.importActual<typeof Ui>('@edforge/ui')),
  useIsPhone: () => m.phone,
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k.replace(/^(nav|common):accountSheet\.install\./, ''), i18n: { language: 'en' } }) }))

const row = () => screen.queryByRole('region', { name: 'title' })
const secondVisit = () => window.localStorage.setItem('edforge:pwa-install-visits', '1')

describe('InstallRow', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetInstallAskForTests()
    Object.assign(m, { way: 'prompt', phone: true, tablet: false })
    m.install.mockClear()
    vi.mocked(toast).mockClear()
  })
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
    resetInstallAskForTests()
  })

  it('stays hidden on the first visit and records it', () => {
    render(<InstallRow />)
    expect(row()).toBeNull()
    expect(window.localStorage.getItem('edforge:pwa-install-visits')).toBe('1')
  })

  it('asks from the second visit with the school’s monogram, and Install opens the browser’s own dialog', async () => {
    secondVisit()
    render(<InstallRow />)
    expect(row()).toHaveTextContent('AR')
    expect(row()).toHaveTextContent('bodyAndroid')
    fireEvent.click(screen.getByRole('button', { name: 'install' }))
    expect(m.install).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(row()).toBeNull())
  })

  it('never asks again once closed, and says where to find it', () => {
    secondVisit()
    render(<InstallRow />)
    fireEvent.click(screen.getByRole('button', { name: 'notNow' }))
    expect(row()).toBeNull()
    expect(toast).toHaveBeenCalledWith('later')
    expect(window.localStorage.getItem('edforge:pwa-install-dismissed')).toBe('1')
  })

  it('shows Safari’s three steps, and Done ends the ask', async () => {
    secondVisit()
    m.way = 'ios'
    render(<InstallRow />)
    fireEvent.click(screen.getByRole('button', { name: 'showMe' }))
    for (const step of ['accountSheet.install.share', 'accountSheet.install.add', 'accountSheet.install.tapAdd']) expect(screen.getByText(step)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'done' }))
    await vi.waitFor(() => expect(row()).toBeNull())
    expect(window.localStorage.getItem('edforge:pwa-install-dismissed')).toBe('1')
  })

  it('asks a desktop nothing, and nothing where it cannot be added', () => {
    secondVisit()
    m.phone = false
    render(<InstallRow />)
    expect(row()).toBeNull()
    cleanup()
    Object.assign(m, { phone: false, tablet: true })
    render(<InstallRow />)
    expect(row()).not.toBeNull()
    cleanup()
    m.way = null
    render(<InstallRow />)
    expect(row()).toBeNull()
  })
})
