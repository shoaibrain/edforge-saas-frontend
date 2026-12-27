import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox, Field, RadioGroup, Switch } from '../forms'

// jsdom has no layout or hit testing, so this stands in for the browser's: the
// input fills the wrapper, and a positioned box painted after it takes the
// click unless it lets the pointer through.
function clickTheSquare(checkbox: HTMLInputElement) {
  const box = checkbox.nextElementSibling as HTMLElement
  expect(box.getAttribute('aria-hidden')).toBe('true')
  expect(checkbox.classList.contains('absolute') && checkbox.classList.contains('inset-0')).toBe(true)
  const boxIsPaintedOver = /(^|\s)(relative|absolute|fixed|sticky)(\s|$)/.test(box.className)
  const boxTakesThePointer = boxIsPaintedOver && !box.classList.contains('pointer-events-none')
  fireEvent.click(boxTakesThePointer ? box : checkbox)
}

describe('choice form controls', () => {
  it('draws the kit check box by default: 22px, 26px on touch, a 1.5px line, radius-xs, no fill until checked', () => {
    render(<Checkbox aria-label="Spring activities fee" defaultChecked />)
    const box = (screen.getByRole('checkbox') as HTMLElement).nextElementSibling as HTMLElement
    for (const c of ['size-[22px]', 'touch:size-[26px]', 'border-[1.5px]', 'rounded-[var(--radius-xs)]']) expect(box.classList).toContain(c)
    expect(box.className).not.toMatch(/transition/)
    expect(box.className).not.toMatch(/(^|\s)border-2(\s|$)/)
    const tick = box.querySelector('svg') as SVGElement
    expect(tick.getAttribute('class')).toContain('size-[15px]')
    expect(tick.getAttribute('stroke-width')).toBe('2.6')
    cleanup()
    render(<Checkbox aria-label="Spring activities fee" />)
    expect(((screen.getByRole('checkbox') as HTMLElement).nextElementSibling as HTMLElement).classList).toContain('bg-transparent')
  })

  it('toggles Checkbox when its square is clicked, with a label', () => {
    render(<Checkbox label="Enable notifications" />)

    const checkbox = screen.getByRole('checkbox', { name: 'Enable notifications' }) as HTMLInputElement
    clickTheSquare(checkbox)
    expect(checkbox.checked).toBe(true)
    clickTheSquare(checkbox)
    expect(checkbox.checked).toBe(false)
  })

  it('toggles a controlled Checkbox when its square is clicked, without a label', () => {
    function Harness() {
      const [checked, setChecked] = useState(false)
      return <Checkbox aria-label="Select row" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
    }

    render(<Harness />)
    const checkbox = screen.getByRole('checkbox', { name: 'Select row' }) as HTMLInputElement
    clickTheSquare(checkbox)
    expect(checkbox.checked).toBe(true)
    clickTheSquare(checkbox)
    expect(checkbox.checked).toBe(false)
  })

  it('toggles Checkbox with label association', () => {
    render(<Checkbox label="Enable notifications" />)

    const checkbox = screen.getByRole('checkbox', { name: 'Enable notifications' }) as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    fireEvent.click(screen.getByText('Enable notifications'))
    expect(checkbox.checked).toBe(true)
  })

  it('supports Field wiring for invalid checkboxes', () => {
    render(
      <Field label="Terms" error="You must accept terms">
        <Checkbox />
      </Field>
    )

    const checkbox = screen.getByRole('checkbox', { name: /Terms/ })
    expect(checkbox.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe('You must accept terms')
  })

  it('selects RadioGroup options', () => {
    function Harness() {
      const [value, setValue] = useState('high')
      return (
        <RadioGroup
          name="school-type"
          value={value}
          onChange={setValue}
          options={[
            { value: 'elementary', label: 'Elementary' },
            { value: 'high', label: 'High School' },
          ]}
        />
      )
    }

    render(<Harness />)
    fireEvent.click(screen.getByRole('radio', { name: 'Elementary' }))
    expect((screen.getByRole('radio', { name: 'Elementary' }) as HTMLInputElement).checked).toBe(true)
  })

  it('toggles Switch state', () => {
    function Harness() {
      const [checked, setChecked] = useState(false)
      return <Switch checked={checked} onChange={setChecked} label="Auto-sync calendars" />
    }

    render(<Harness />)
    const toggle = screen.getByRole('switch', { name: 'Auto-sync calendars' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })

  it('groups RadioGroup radios under one name without an explicit name prop', () => {
    render(
      <RadioGroup
        value="high"
        onChange={() => {}}
        options={[
          { value: 'elementary', label: 'Elementary' },
          { value: 'high', label: 'High School' },
        ]}
      />
    )

    const first = screen.getByRole('radio', { name: 'Elementary' }) as HTMLInputElement
    const second = screen.getByRole('radio', { name: 'High School' }) as HTMLInputElement
    expect(first.name).toBeTruthy()
    expect(first.name).toBe(second.name)
  })

  it('names a Field-wrapped Switch via its surrounding label', () => {
    render(
      <Field label="Dual date display" optionalText={null}>
        <Switch checked onChange={() => {}} />
      </Field>
    )

    // accessible name resolves through aria-labelledby -> Field label
    expect(screen.getByRole('switch', { name: /Dual date display/ })).toBeTruthy()
  })
})
