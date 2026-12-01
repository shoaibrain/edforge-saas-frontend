/**
 * L-11: the first open of Finance on a phone shows the root page's shape (the
 * large title in the header, the search, two cards), not a blank page under a
 * small section title.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'

const path = vi.hoisted(() => ({ value: '/finance' }))
vi.mock('../../../hooks/useSidebarModule', () => ({ usePathname: () => path.value }))

import { ModuleLoading } from '../ModuleLoading'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => {
  resetViewport()
  path.value = '/finance'
})

describe('ModuleLoading', () => {
  it('on a phone at the Finance root, publishes the large title and draws the search and two cards', () => {
    setPhone()
    const { container, unmount } = render(<ModuleLoading moduleId="finance" />)
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Finance' })
    expect(screen.getByRole('status', { name: 'Loading module...' })).toBeInTheDocument()
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3)
    unmount()
    expect(getPhoneChrome()).toBeNull()
  })

  it('keeps the quiet loader deeper in Finance and on a desktop', () => {
    setPhone()
    path.value = '/finance/invoices'
    const { unmount } = render(<ModuleLoading moduleId="finance" />)
    expect(getPhoneChrome()).toBeNull()
    expect(document.querySelector('.ef-quiet-load')).not.toBeNull()
    unmount()
    setDesktop()
    path.value = '/finance'
    render(<ModuleLoading moduleId="finance" />)
    expect(getPhoneChrome()).toBeNull()
    expect(document.querySelector('.ef-quiet-load')).not.toBeNull()
  })
})
