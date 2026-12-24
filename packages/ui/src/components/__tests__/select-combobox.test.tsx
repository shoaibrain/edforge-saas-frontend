import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Combobox, Select, type SelectOption } from '../forms'

const schoolOptions: SelectOption[] = [
  { value: 'elementary', label: 'Elementary' },
  { value: 'middle', label: 'Middle', disabled: true },
  { value: 'high', label: 'High School', description: 'Grades 9–12' },
]

function SelectHarness() {
  const [value, setValue] = useState<string | null>(null)
  return (
    <Select
      label="School type"
      value={value}
      onChange={setValue}
      options={schoolOptions}
      placeholder="Choose a school type"
    />
  )
}

function ComboboxHarness() {
  const [value, setValue] = useState<string | null>(null)
  return (
    <Combobox
      label="Parent district"
      value={value}
      onChange={setValue}
      options={[
        { value: 'north', label: 'North District' },
        { value: 'south', label: 'South District' },
      ]}
      placeholder="Search districts"
    />
  )
}

describe('Select', () => {
  it('is the browser\'s own select, so its own picker opens on every device (ruling 00:26)', async () => {
    const user = userEvent.setup()
    render(<SelectHarness />)

    const select = screen.getByRole('combobox', { name: /School type/ }) as HTMLSelectElement
    expect(select.tagName).toBe('SELECT')
    expect(select).toHaveDisplayValue('Choose a school type')
    await user.selectOptions(select, 'High School, Grades 9–12')
    expect(select).toHaveDisplayValue('High School, Grades 9–12')
    expect(select.value).toBe('high')
  })

  it('keeps disabled options and the placeholder out of reach unless it can be cleared', () => {
    const { rerender } = render(<Select label="School type" value="elementary" onChange={() => {}} options={schoolOptions} placeholder="None" />)
    const options = screen.getAllByRole('option') as HTMLOptionElement[]
    expect(options.map((o) => [o.textContent, o.disabled])).toEqual([
      ['None', true],
      ['Elementary', false],
      ['Middle', true],
      ['High School, Grades 9–12', false],
    ])
    rerender(<Select label="School type" value="elementary" onChange={() => {}} options={schoolOptions} placeholder="None" clearable />)
    expect((screen.getAllByRole('option')[0] as HTMLOptionElement).disabled).toBe(false)
  })

  it('answers null when the cleared placeholder is chosen', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Select label="School type" value="elementary" onChange={onChange} options={schoolOptions} placeholder="None" clearable />)
    await user.selectOptions(screen.getByRole('combobox', { name: /School type/ }), 'None')
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('applies className to the control wrapper even without a label', () => {
    render(
      <Select
        aria-label="Filter"
        className="w-44"
        value={null}
        onChange={() => undefined}
        options={schoolOptions}
      />
    )
    const select = screen.getByRole('combobox', { name: /Filter/ })
    expect(select.parentElement?.className).toContain('w-44')
  })

  it('renders invalid field state and error message', () => {
    render(
      <Select
        label="Calendar system"
        value={null}
        onChange={() => undefined}
        options={[]}
        error="Calendar system is required"
      />
    )

    const select = screen.getByRole('combobox', { name: /Calendar system/ })
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('Calendar system is required')
  })
})

describe('Select emptyAction', () => {
  it('offers the action under an empty picker and runs it', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Select label="Course" value={null} onChange={() => {}} options={[]} emptyAction={{ label: 'Add a course', onSelect }} />)

    await user.click(screen.getByRole('button', { name: 'Add a course' }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('hides the action once there are options, or while they load', () => {
    const { rerender } = render(<Select label="Course" value={null} onChange={() => {}} options={schoolOptions} emptyAction={{ label: 'Add a course', onSelect: () => {} }} />)
    expect(screen.queryByRole('button', { name: 'Add a course' })).toBeNull()
    rerender(<Select label="Course" value={null} onChange={() => {}} options={[]} loading emptyAction={{ label: 'Add a course', onSelect: () => {} }} />)
    expect(screen.queryByRole('button', { name: 'Add a course' })).toBeNull()
  })
})

describe('Combobox', () => {
  it('filters options and selects the matching result', async () => {
    const user = userEvent.setup()
    render(<ComboboxHarness />)

    const input = screen.getByRole('combobox', { name: /Parent district/ })
    await user.type(input, 'South')
    await user.click(await screen.findByRole('option', { name: /South District/ }))

    expect((input as HTMLInputElement).value).toBe('South District')
  })

  it('renders an empty filtered state', async () => {
    const user = userEvent.setup()
    render(<ComboboxHarness />)

    await user.type(screen.getByRole('combobox', { name: /Parent district/ }), 'zzz')
    expect(await screen.findByText('No options match that search.')).toBeTruthy()
  })
})
