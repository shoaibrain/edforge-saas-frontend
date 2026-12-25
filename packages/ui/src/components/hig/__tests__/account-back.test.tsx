/**
 * "‹ Account" (#760, spike CA-6): a setup page opened from the account sheet
 * goes back to the page the sheet was opened over; reached any other way it
 * keeps its own parent.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { isAccountSheetRequested, clearAccountSheetRequest, startAccountTrip } from '@edforge/config/account-sheet'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { MobilePageFrame, useAccountBack, type MobilePageBack } from '..'

function SetupPage({ fallback }: { fallback: MobilePageBack }) {
  const back = useAccountBack(fallback)
  return (
    <MobilePageFrame title="Periods and bells" back={back}>
      <p>periods</p>
    </MobilePageFrame>
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setPhone()
  sessionStorage.clear()
  delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  window.history.replaceState({ __TSR_index: 0 }, '', '/home')
})

afterEach(async () => {
  cleanup()
  resetViewport()
  clearAccountSheetRequest()
  vi.restoreAllMocks()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

describe('useAccountBack', () => {
  it('keeps the page own back when it was not opened from the sheet', () => {
    window.history.pushState({ __TSR_index: 1 }, '', '/academics/setup/day')
    const onPress = vi.fn()
    render(<SetupPage fallback={{ label: 'Academics', href: '/academics', onPress }} />)
    fireEvent.click(screen.getByRole('link', { name: 'Academics' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('reads "Account" on the sheet trip and goes back to the opener, where the sheet shows again', () => {
    window.history.pushState({ __TSR_index: 3 }, '', '/finance/payments')
    window.history.pushState({ __TSR_index: 3, efSheet: 'k' }, '', '/finance/payments')
    startAccountTrip({ from: '/finance/payments', to: '/academics/setup/day', replace: true })
    window.history.replaceState({ __TSR_index: 3 }, '', '/academics/setup/day')
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    const fallback = vi.fn()
    render(<SetupPage fallback={{ label: 'Academics', href: '/academics', onPress: fallback }} />)

    const back = screen.getByRole('link', { name: 'Account' })
    expect(back).toHaveAttribute('href', '/finance/payments')
    fireEvent.click(back)
    expect(go).toHaveBeenCalledWith(-1)
    expect(fallback).not.toHaveBeenCalled()
    expect(isAccountSheetRequested()).toBe(true)
  })

  it('says "खाता" in Nepali', async () => {
    await i18n.changeLanguage('ne')
    window.history.pushState({ __TSR_index: 1 }, '', '/home')
    startAccountTrip({ from: '/home', to: '/settings/security', replace: true })
    window.history.replaceState({ __TSR_index: 1 }, '', '/settings/security')
    render(<SetupPage fallback={{ label: 'Settings', href: '/settings' }} />)
    expect(screen.getByRole('link', { name: 'खाता' })).toBeInTheDocument()
  })
})
