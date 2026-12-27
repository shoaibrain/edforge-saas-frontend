import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { NativeSelect, type SelectOption } from '../forms'

const schoolOptions: SelectOption[] = [
  { value: 'elementary', label: 'Elementary' },
  { value: 'middle', label: 'Middle', disabled: true },
  { value: 'high', label: 'High School', description: 'Grades 9–12' },
]

function Harness() {
  const [value, setValue] = useState<string | null>(null)
  return <NativeSelect label="School type" value={value} onChange={setValue} options={schoolOptions} placeholder="Choose a school type" />
}

describe('NativeSelect', () => {
  it("is the browser's own select, so its own picker opens on every device (ruling 00:26)", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const select = screen.getByRole('combobox', { name: /School type/ }) as HTMLSelectElement
    expect(select.tagName).toBe('SELECT')
    expect(select).toHaveDisplayValue('Choose a school type')
    await user.selectOptions(select, 'High School, Grades 9–12')
    expect(select.value).toBe('high')
  })

  it('keeps disabled options and the placeholder out of reach unless it can be cleared', () => {
    const { rerender } = render(<NativeSelect label="School type" value="elementary" onChange={() => {}} options={schoolOptions} placeholder="None" />)
    const options = screen.getAllByRole('option') as HTMLOptionElement[]
    expect(options.map((o) => [o.textContent, o.disabled])).toEqual([
      ['None', true],
      ['Elementary', false],
      ['Middle', true],
      ['High School, Grades 9–12', false],
    ])
    rerender(<NativeSelect label="School type" value="elementary" onChange={() => {}} options={schoolOptions} placeholder="None" clearable />)
    expect((screen.getAllByRole('option')[0] as HTMLOptionElement).disabled).toBe(false)
  })

  it('answers null when the cleared placeholder is chosen', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<NativeSelect label="School type" value="elementary" onChange={onChange} options={schoolOptions} placeholder="None" clearable />)
    await user.selectOptions(screen.getByRole('combobox', { name: /School type/ }), 'None')
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('is disabled and says why while loading or with nothing to choose, and offers the empty action', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const { rerender } = render(<NativeSelect label="Course" value={null} onChange={() => {}} options={[]} loading />)
    expect(screen.getByRole('combobox', { name: /Course/ })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: /Course/ })).toHaveDisplayValue('Loading…')
    rerender(<NativeSelect label="Course" value={null} onChange={() => {}} options={[]} emptyMessage="No courses yet" emptyAction={{ label: 'Add a course', onSelect }} />)
    expect(screen.getByRole('combobox', { name: /Course/ })).toHaveDisplayValue('No courses yet')
    await user.click(screen.getByRole('button', { name: 'Add a course' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('marks an invalid field and links its error', () => {
    render(<NativeSelect label="Calendar system" value={null} onChange={() => undefined} options={[]} error="Calendar system is required" />)
    expect(screen.getByRole('combobox', { name: /Calendar system/ })).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert').textContent).toBe('Calendar system is required')
  })
})
