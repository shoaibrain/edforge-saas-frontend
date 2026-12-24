/**
 * SK-1 StatusWord: the five tones (info draws neutral), the review's
 * `.ef-badge` look, the word in the accessible name, a zero never highlighted,
 * thin percentages in text-tertiary (C-5), and state-*-fg on state-*-bg at
 * 5.4:1 or better in all four themes.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Hourglass } from 'lucide-react'
import { StatusWord, type StatusWordTone } from '../StatusWord'
import { contrast, resolveThemes, rgbOf, THEMES } from '../../../../theme/src/token-themes.mjs'

type Rgb = [number, number, number]
const themes = resolveThemes() as Record<string, Record<string, string>>

describe('StatusWord', () => {
  it.each([
    ['success', 'success', 'Paid'],
    ['warning', 'warning', '9 days late'],
    ['danger', 'danger', 'Absent'],
    ['neutral', 'neutral', 'Draft'],
    ['info', 'neutral', 'Not due yet'],
  ] as [StatusWordTone, string, string][])('%s draws the %s chip with its word', (tone, drawn, label) => {
    render(<StatusWord tone={tone} label={label} />)
    const chip = screen.getByText(label)
    expect(chip).toHaveAttribute('data-tone', drawn)
    const fg = drawn === 'neutral' ? 'text-secondary' : `state-${drawn}-fg`
    const bg = drawn === 'neutral' ? 'background-tertiary' : `state-${drawn}-bg`
    expect(chip.className).toContain(`text-[rgb(var(--${fg}))]`)
    expect(chip.className).toContain(`bg-[rgb(var(--${bg}))]`)
    expect(chip.className).toMatch(/\bh-6\b/)
    expect(chip.className).toContain('rounded-[var(--radius-xs)]')
    // 12px with the line height of where it sits (.ef-badge sets the size only).
    /* allow-arbitrary-spacing: a size with no line height of its own, as .ef-badge draws it */
    expect(chip.className).toContain('text-[12px]')
    expect(chip.className).toMatch(/\bfont-semibold\b/)
  })

  it('names itself by the word, with the glyph hidden from assistive tech', () => {
    render(
      <button type="button">
        <StatusWord tone="warning" label="Waiting" glyph={<Hourglass />} />
      </button>,
    )
    expect(screen.getByRole('button', { name: 'Waiting' })).toBeInTheDocument()
    expect(document.querySelector('.lucide-hourglass')!.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('draws a 14px glyph by default for success, warning and danger, none for neutral, and none when glyph is null', () => {
    const { rerender, container } = render(<StatusWord tone="success" label="Paid" />)
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.firstElementChild!.className).toContain('[&_svg]:size-3.5')
    rerender(<StatusWord tone="neutral" label="Draft" />)
    expect(container.querySelector('svg')).toBeNull()
    rerender(<StatusWord tone="danger" label="Failed" glyph={null} />)
    expect(container.querySelector('svg')).toBeNull()
  })

  it('never highlights a zero', () => {
    render(<StatusWord tone="warning" label="0 late" count={0} />)
    expect(screen.getByText('0 late')).toHaveAttribute('data-tone', 'neutral')
  })

  it('draws a percentage on less than half its data in text-tertiary, not green (C-5)', () => {
    render(<StatusWord tone="success" label="96% · 3 of 8 days marked" coverage={0.375} />)
    const word = screen.getByText('96% · 3 of 8 days marked')
    expect(word).toHaveAttribute('data-tone', 'neutral')
    expect(word.className).toContain('text-[rgb(var(--text-tertiary))]')
    expect(word.className).not.toContain('state-success')
  })

  it('has a word-only form for row sub lines, in the tone ink without the chip', () => {
    render(<StatusWord tone="warning" label="Fee 9 days late" form="word" />)
    const word = screen.getByText('Fee 9 days late')
    expect(word.className).toContain('text-[rgb(var(--state-warning-fg))]')
    expect(word.className).not.toMatch(/\bbg-/)
  })
})

describe('StatusWord contrast tokens', () => {
  const pairs: [string, string][] = [
    ['state-success-fg', 'state-success-bg'],
    ['state-warning-fg', 'state-warning-bg'],
    ['state-danger-fg', 'state-danger-bg'],
    ['text-secondary', 'background-tertiary'],
  ]
  for (const theme of THEMES as string[]) {
    it.each(pairs)(`${theme}: %s on %s is 5.4:1 or better`, (fg, bg) => {
      const ratio = contrast(rgbOf(themes[theme], fg) as Rgb, rgbOf(themes[theme], bg) as Rgb)
      expect(ratio).toBeGreaterThanOrEqual(5.4)
    })
  }
})
