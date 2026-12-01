/**
 * Meter (#717 F0b): one quantity against its whole, clamped, with optional
 * term gaps and a visible "Today" marker. The image's name carries the numbers.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { Meter } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const fills = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-fill]'))

describe('Meter', () => {
  it('is an image named by label, filled in the tone mark over the track', () => {
    render(<Meter value={30} max={120} tone="finance" label="30 of 120 collected" />)
    const meter = screen.getByRole('img', { name: '30 of 120 collected' })
    const [fill] = fills(meter)
    expect(fill.style.width).toBe('25%')
    expect(fill.style.backgroundColor).toBe('rgb(var(--area-finance-mark))')
    expect(meter.querySelector('[data-segment]')!.className).toContain('bg-[rgb(var(--track))]')
  })

  it('clamps the value to the range and draws an empty track when max is not positive', () => {
    const { rerender } = render(<Meter value={500} max={100} tone="success" label="m" />)
    expect(fills(screen.getByRole('img'))[0].style.width).toBe('100%')
    rerender(<Meter value={-5} max={100} tone="success" label="m" />)
    expect(fills(screen.getByRole('img'))).toHaveLength(0)
    rerender(<Meter value={5} max={0} tone="success" label="m" />)
    expect(fills(screen.getByRole('img'))).toHaveLength(0)
    expect(screen.getByRole('img').querySelectorAll('[data-segment]')).toHaveLength(1)
  })

  it('splits the track at segment boundaries and fills across them', () => {
    render(<Meter value={150} max={300} tone="academics" segments={[100, 200, 0, 300, 999]} label="Year" />)
    const meter = screen.getByRole('img')
    expect(meter.querySelectorAll('[data-segment]')).toHaveLength(3)
    expect(fills(meter).map((f) => f.style.width)).toEqual(['100%', '50%'])
  })

  it('shows the marker label at its position', () => {
    render(<Meter value={40} max={200} tone="warning" marker={{ at: 50, label: 'Today' }} label="Year" size="sm" />)
    const marker = screen.getByRole('img').querySelector<HTMLElement>('[data-marker]')!
    expect(marker.style.left).toBe('25%')
    expect(marker).toHaveTextContent('Today')
  })

  it('passes Nepali labels through', async () => {
    await i18n.changeLanguage('ne')
    render(<Meter value={64} max={120} tone="academics" marker={{ at: 64, label: 'आज' }} label="दोस्रो त्रैमासिक: १२० मध्ये ६४ दिन" />)
    const meter = screen.getByRole('img', { name: 'दोस्रो त्रैमासिक: १२० मध्ये ६४ दिन' })
    expect(meter).toHaveTextContent('आज')
  })
})
