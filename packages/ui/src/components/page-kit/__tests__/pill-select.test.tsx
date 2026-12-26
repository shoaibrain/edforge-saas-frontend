import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PillSelect } from '../PillSelect'

const options = [
  { value: 'maths', label: 'Maths' },
  { value: 'science', label: 'Science' },
]

describe('PillSelect', () => {
  it('opens on Enter and chooses with the arrows and Enter', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<PillSelect label="Subject" value="maths" options={options} onChange={onChange} />)
    await user.tab()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('listbox')).toBeTruthy()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('science')
  })
})
