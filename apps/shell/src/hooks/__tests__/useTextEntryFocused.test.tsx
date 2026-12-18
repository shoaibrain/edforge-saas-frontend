import { describe, expect, it } from 'vitest'
import { act, render, renderHook } from '@testing-library/react'
import { isTextEntry, useTextEntryFocused } from '../useTextEntryFocused'

describe('isTextEntry — fields that bring up the soft keyboard', () => {
  const make = (html: string) => {
    const host = document.createElement('div')
    host.innerHTML = html
    return host.firstElementChild
  }

  it.each([
    ['<input type="text">', true],
    ['<input type="search">', true],
    ['<input type="number">', true],
    ['<input>', true],
    ['<textarea></textarea>', true],
    ['<input type="checkbox">', false],
    ['<input type="radio">', false],
    ['<input type="text" readonly>', false],
    ['<input type="text" disabled>', false],
    ['<button>Save</button>', false],
    ['<select><option>1</option></select>', false],
  ])('%s → %s', (html, expected) => {
    expect(isTextEntry(make(html))).toBe(expected)
  })

  it('a contenteditable region counts', () => {
    const el = document.createElement('div')
    el.contentEditable = 'true'
    Object.defineProperty(el, 'isContentEditable', { value: true })
    expect(isTextEntry(el)).toBe(true)
  })
})

describe('useTextEntryFocused', () => {
  it('follows focus into and out of a text field', async () => {
    const { getByRole } = render(
      <div>
        <input aria-label="Name" />
        <button type="button">Save</button>
      </div>,
    )
    const { result } = renderHook(() => useTextEntryFocused())
    expect(result.current).toBe(false)
    act(() => getByRole('textbox').focus())
    expect(result.current).toBe(true)
    await act(async () => {
      getByRole('button').focus()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(result.current).toBe(false)
  })

  it('a field inside the search surface keeps the dock: search lives in it (DK-13)', () => {
    const { getByRole } = render(
      <div data-search-surface="">
        <input type="search" aria-label="Search" />
      </div>,
    )
    const { result } = renderHook(() => useTextEntryFocused())
    act(() => getByRole('searchbox').focus())
    expect(result.current).toBe(false)
  })
})
