import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StickySaveBar } from '../FormSection'

describe('StickySaveBar on a narrow phone', () => {
  const row = () => screen.getByRole('button', { name: 'Add' }).parentElement!

  it('lets the button wrap when a switch sits beside it', () => {
    render(<StickySaveBar primary={{ label: 'Add', onPress: () => {} }} leading={<span>Add another</span>} />)
    expect(row().className).toContain('flex-wrap')
  })

  it('keeps one row when the button stands alone', () => {
    render(<StickySaveBar primary={{ label: 'Add', onPress: () => {} }} />)
    expect(row().className).not.toContain('flex-wrap')
  })
})
