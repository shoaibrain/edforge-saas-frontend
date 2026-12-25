/**
 * The Settings parts (SS0): page frame, card, row, card-plus-rail, save bar,
 * the language picker and the receipt preview.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within, act } from '@testing-library/react'
import type { ReactNode } from 'react'

vi.mock('@edforge/i18n', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

import {
  SettingsCard,
  SettingsFrame,
  SettingsRow,
  SettingsSplit,
  UnsavedChangesBar,
} from '../SettingsShared'
import { LanguagePicker } from '../LanguagePicker'
import { ReceiptPreview } from '../ReceiptPreview'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'

afterEach(() => {
  resetViewport()
  vi.restoreAllMocks()
})

describe('Settings parts', () => {
  it('phones: a row stacks its control under the label', () => {
    render(<SettingsRow title="Clock" action={<button type="button">24-hour</button>} />)
    const row = screen.getByRole('group', { name: 'Clock' })
    expect(row.className).toContain('phone:grid-cols-1')
  })

  it('phones: the save bar clears the home indicator and gives each action half the width', () => {
    render(<UnsavedChangesBar isDirty onReset={() => {}} onSave={() => {}} />)
    const bar = screen.getByRole('region')
    expect(bar.className).toContain('var(--safe-bottom)')
    for (const button of within(bar).getAllByRole('button')) expect(button.className).toContain('phone:flex-1')
  })

  it('frame: a visible title from 768 px (S7-08, #902) and one lead line', () => {
    const page = (
      <SettingsFrame title="Preferences" lead="How EdForge looks and reads for you.">
        <p>body</p>
      </SettingsFrame>
    )
    const { unmount } = render(page)
    const heading = screen.getByRole('heading', { level: 1, name: 'Preferences' })
    expect(heading).not.toHaveClass('sr-only')
    expect(heading.className).not.toContain('md:sr-only')
    expect(screen.getByText('How EdForge looks and reads for you.')).toBeInTheDocument()
    unmount()

    // A phone without a back is unchanged: its heading stays for screen readers.
    setPhone()
    render(page)
    expect(screen.getByRole('heading', { level: 1, name: 'Preferences' })).toHaveClass('sr-only')
  })

  it('frame with a back: a pushed screen on a phone, with no module switch (#760); the page elsewhere', () => {
    const page = (
      <SettingsFrame title="Sign-in and security" lead="Your password and devices." back={{ label: 'Account', href: '/home' }}>
        <p>body</p>
      </SettingsFrame>
    )
    const { unmount } = render(page)
    expect(screen.getByRole('heading', { level: 1, name: 'Sign-in and security' })).not.toHaveClass('sr-only')
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument()
    unmount()

    setPhone()
    render(page)
    // No large title on a settings screen (#1246): the name is in the 44 pt bar; the h1 stays for screen readers.
    expect(screen.getByRole('heading', { level: 1, name: 'Sign-in and security' })).toHaveClass('sr-only')
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/home')
    expect(screen.getByText('Your password and devices.')).toBeInTheDocument()
    expect(getPhoneChrome()?.chrome).toBe('pushed')
  })

  it('card: its title names the region; a foot line sits under the body', () => {
    render(
      <SettingsCard title="Notifications" description="What EdForge tells you about." footer="Changes save as you make them.">
        <p>rows</p>
      </SettingsCard>,
    )
    const card = screen.getByRole('region', { name: 'Notifications' })
    expect(within(card).getByText('What EdForge tells you about.')).toBeInTheDocument()
    expect(within(card).getByText('Changes save as you make them.')).toBeInTheDocument()
  })

  it('card without a title takes its label', () => {
    render(<SettingsCard label="Your preferences">rows</SettingsCard>)
    expect(screen.getByRole('region', { name: 'Your preferences' })).toBeInTheDocument()
  })

  it('row: the setting name labels its control', () => {
    render(<SettingsRow title="Clock" description="Receipts show 15:08" action={<button type="button">24-hour</button>} />)
    const row = screen.getByRole('group', { name: 'Clock' })
    expect(within(row).getByText('Receipts show 15:08')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: '24-hour' })).toBeInTheDocument()
  })

  it('card + rail: both columns render', () => {
    render(<SettingsSplit rail={<aside aria-label="How others see you">rail</aside>}>main</SettingsSplit>)
    expect(screen.getByRole('complementary', { name: 'How others see you' })).toBeInTheDocument()
    expect(screen.getByText('main')).toBeInTheDocument()
  })

  it('save bar: hidden while clean; says what saving does; Discard and Save', () => {
    const onReset = vi.fn()
    const onSave = vi.fn()
    const { rerender } = render(<UnsavedChangesBar isDirty={false} onReset={onReset} onSave={onSave} />)
    expect(screen.queryByRole('region', { name: 'parts.saveBar.label' })).not.toBeInTheDocument()
    rerender(<UnsavedChangesBar isDirty onReset={onReset} onSave={onSave} message="Everyone will see you as Asha Karki." saveLabel="Save for all 6 schools" />)
    const bar = screen.getByRole('region', { name: 'parts.saveBar.label' })
    expect(within(bar).getByText('Everyone will see you as Asha Karki.')).toBeInTheDocument()
    fireEvent.click(within(bar).getByRole('button', { name: 'parts.saveBar.discard' }))
    fireEvent.click(within(bar).getByRole('button', { name: 'Save for all 6 schools' }))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('language picker: English and Nepali only, native name first', async () => {
    const onChange = vi.fn()
    render(<LanguagePicker value="en" onChange={onChange} label="Language" />)
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }))
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveTextContent('English')
    expect(options[1]).toHaveTextContent('नेपाली')
    expect(options[1]).toHaveTextContent('parts.languages.ne')
    expect(options[1]).toHaveAttribute('lang', 'ne')
    fireEvent.click(options[1])
    expect(onChange).toHaveBeenCalledWith('ne')
    await act(async () => {})
  })

  it.each([
    ['https://files.example.test/logo.png?sig=1', true],
    ['https://files.example.test/logo.webp', true],
    ['https://files.example.test/logo.svg?sig=1', false],
  ])('the receipt preview draws a logo only when it prints: %s', (logoUrl, shown) => {
    const { container } = render(<ReceiptPreview name="Alder Ridge School" amount="$120.00" logoUrl={logoUrl} />)
    expect(container.querySelector('img') !== null).toBe(shown)
  })

  it('receipt preview: labelled as a sample, with the amount as formatted', () => {
    render(<ReceiptPreview name="Scoggins Middle School" amount="रू 12,500.00" date="7 Mangsir 2083" />)
    const receipt = screen.getByRole('figure', { name: 'parts.receipt.label' })
    expect(within(receipt).getByText('parts.receipt.sample')).toBeInTheDocument()
    expect(within(receipt).getAllByText('रू 12,500.00')).toHaveLength(2)
    expect(within(receipt).getByText('SM')).toBeInTheDocument()
  })
})
