import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { ConfirmSheet } from '../ConfirmSheet'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('ConfirmSheet that asks or only tells', () => {
  it('neutral: two equal grey buttons, neither filled nor red', () => {
    render(<ConfirmSheet open tone="neutral" title="Take back this leave?" confirmLabel="Take it back" cancelLabel="Keep it" onConfirm={vi.fn()} onCancel={vi.fn()} />)
    const [keep, take] = [screen.getByRole('button', { name: 'Keep it' }), screen.getByRole('button', { name: 'Take it back' })]
    for (const button of [keep, take]) {
      expect(button.className).toContain('bg-[rgb(var(--background-tertiary))]')
      expect(button.className).not.toMatch(/action-(primary|danger)/)
    }
  })

  it('without onConfirm: one Close button', async () => {
    const onCancel = vi.fn()
    render(<ConfirmSheet open title="This leave is already approved" onCancel={onCancel} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
