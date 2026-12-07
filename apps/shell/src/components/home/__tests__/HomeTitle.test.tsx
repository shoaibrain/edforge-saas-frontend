/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * S7-08 (#902): Today has a visible title on a tablet and desktop (P-4
 * board 1). Phones render PhoneToday, which titles itself.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { resetViewport, setTablet } from '../../../../../../test-utils/phone'
import { HomeTitle } from '../HomeTitle'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  resetViewport()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

describe('Today’s title', () => {
  it('is a visible h1 named Today at 820 px, never for screen readers only', () => {
    setTablet()
    render(<HomeTitle />)
    const h1 = screen.getByRole('heading', { level: 1, name: 'Today' })
    expect(h1).not.toHaveClass('sr-only')
    expect(h1.className).not.toContain('md:sr-only')
  })

  it('reads आज in Nepali, the dock’s name for the place', async () => {
    await i18n.changeLanguage('ne')
    render(<HomeTitle />)
    expect(screen.getByRole('heading', { level: 1, name: 'आज' })).toBeInTheDocument()
  })
})
