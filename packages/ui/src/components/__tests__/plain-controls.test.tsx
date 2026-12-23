import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
<<<<<<< HEAD
import { Field, PlainCheckbox, PlainInput } from '../forms'
=======
import { Field, PlainCheckbox, PlainInput, PlainTextarea } from '../forms'
>>>>>>> shoaibrainwithclaude/project-thread-firbh8-schedule

describe('plain controls', () => {
  it('PlainInput takes the Field id, description and invalid state, and only the caller classes for its look', () => {
    render(
      <Field label="Search students" required helperText="Name or ID" error="Too long">
        <PlainInput className="kit-look" />
      </Field>,
    )
    const input = screen.getByRole('textbox', { name: /Search students/ })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBeTruthy()
    expect(input.className).toBe('min-w-0 border-0 bg-transparent outline-none kit-look')
  })

  it('PlainInput keeps a search type', () => {
    render(<PlainInput type="search" aria-label="Search" />)
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeTruthy()
  })

  it('PlainCheckbox mirrors indeterminate onto the element and draws no box of its own', () => {
    const { rerender } = render(<PlainCheckbox aria-label="Select all" indeterminate checked={false} onChange={() => {}} />)
    const box = screen.getByRole('checkbox', { name: 'Select all' }) as HTMLInputElement
    expect(box.indeterminate).toBe(true)
    expect(box.className).toContain('appearance-none')
    rerender(<PlainCheckbox aria-label="Select all" checked onChange={() => {}} />)
    expect(box.indeterminate).toBe(false)
    expect(box.checked).toBe(true)
  })
})
<<<<<<< HEAD
=======

describe('PlainTextarea', () => {
  it('takes the Field wiring and has no resize handle or box of its own', () => {
    render(
      <Field label="Message" required error="Too long">
        <PlainTextarea className="kit-look" />
      </Field>,
    )
    const box = screen.getByRole('textbox', { name: /Message/ })
    expect(box.tagName).toBe('TEXTAREA')
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(box.className).toBe('min-w-0 resize-none border-0 bg-transparent outline-none kit-look')
  })
})
>>>>>>> shoaibrainwithclaude/project-thread-firbh8-schedule
