/**
 * A Finance setup page's frame (#760): pushed with "‹ Finance" on a phone held
 * upright; landscape, tablet and desktop keep the page as it was.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

import { SetupFrame } from '../SetupFrame'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => {
  cleanup()
  resetViewport()
})

describe('SetupFrame', () => {
  it('held upright: a pushed screen whose back reads "Finance"', () => {
    setPhone()
    render(<SetupFrame title="Fee structures"><p>body</p></SetupFrame>)
    expect(screen.getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance')
    expect(screen.getByText('body')).toBeInTheDocument()
  })

  it.each([
    ['phone landscape', setLandscapePhone],
    ['desktop', () => setDesktop()],
  ])('%s keeps the page as it was: no back, the title for screen readers only', (_name, size) => {
    size()
    render(<SetupFrame title="Fee structures"><p>body</p></SetupFrame>)
    expect(screen.queryByRole('link', { name: 'Finance' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Fee structures' })).toHaveClass('sr-only')
  })
})
