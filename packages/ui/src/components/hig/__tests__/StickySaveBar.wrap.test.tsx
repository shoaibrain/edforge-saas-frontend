import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StickySaveBar } from '../FormSection'

const css = readFileSync(resolve(__dirname, '../../../../../theme/src/states.css'), 'utf8')

describe('StickySaveBar on a narrow phone', () => {
  it('gives a switch its own row above the button, as the kit wraps the task dock', () => {
    render(<StickySaveBar primary={{ label: 'Add', onPress: () => {} }} leading={<span>Add another</span>} />)
    const bar = screen.getByRole('button', { name: 'Add' }).parentElement!
    expect(bar).toHaveAttribute('data-save-bar')
    expect(screen.getByText('Add another').parentElement).toBe(bar)
    expect(css).toMatch(/\.ef-savebar:is\(\[data-device="phone"\], \[data-device="ipad"\]\) \{[^}]*flex-wrap: wrap/)
    expect(css).toMatch(/> :not\(\.ef-btn\):not\(\.circ\) \{ order: -1; flex: 1 0 100%/)
  })

  it('leaves the button alone in the bar when nothing sits beside it, so the kit can fill the row', () => {
    render(<StickySaveBar primary={{ label: 'Add', onPress: () => {} }} />)
    expect(screen.getByRole('button', { name: 'Add' }).parentElement!.children).toHaveLength(1)
  })

  it('lets the pill grow with a long label, as the kit does, so no words spill out of it', () => {
    const pill = /\.ef-savebar:is\(\[data-device="phone"\], \[data-device="ipad"\]\) > \.ef-btn \{([^}]*)\}/.exec(css)![1]
    expect(pill).toMatch(/height: auto; min-height: var\(--dkh\); padding: 5px 14px/)
  })
})
