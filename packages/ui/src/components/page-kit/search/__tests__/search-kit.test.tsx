import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SearchField, SearchNone, SearchOption, SearchResults, SearchSection, SearchSurface, highlight, selectedIndex, useSearchList } from '..'

const ROWS = ['Ethan Carter', 'Ethan Brooks', 'Ethel Park']

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [query, setQuery] = useState('Eth')
  const [picked, setPicked] = useState(-1)
  const list = useSearchList(ROWS.length, setPicked, query)
  return (
    <SearchSurface onClose={onClose}>
      <SearchField query={query} onQuery={setQuery} hint="Try a name" listId="k-res"
        activeId={list.active >= 0 ? `k-${list.active}` : undefined} onKeyDown={list.onKeyDown} />
      <SearchResults id="k-res" status={`${ROWS.length} results`}>
        <SearchSection title="Students" />
        {ROWS.map((r, i) => (
          <SearchOption key={r} id={`k-${i}`} lead={<svg />} title={highlight(r, query)} sub="Grade 8 B"
            active={list.active === i} open={picked === i} selected={selectedIndex(list.active, picked) === i} say={`${r} is in Grade 8 B.`}
            actions={<button type="button">Take a payment</button>} onPick={() => setPicked(i)} />
        ))}
      </SearchResults>
    </SearchSurface>
  )
}

describe('Search list, first row ready', () => {
  function First({ count, onPick }: { count: number; onPick: (i: number) => void }) {
    const list = useSearchList(count, onPick, 'q', { first: true })
    return <input aria-label="q" data-active={list.active} onKeyDown={list.onKeyDown} />
  }

  it('Enter acts on the first result without an arrow key, also once results arrive', async () => {
    const onPick = vi.fn()
    const { rerender } = render(<First count={0} onPick={onPick} />)
    expect(screen.getByLabelText('q')).toHaveAttribute('data-active', '-1')
    rerender(<First count={3} onPick={onPick} />)
    await userEvent.type(screen.getByLabelText('q'), '{Enter}')
    expect(onPick).toHaveBeenCalledWith(0)
  })
})

describe('Search kit', () => {
  it('opens as a modal dialog with a combobox that drives the listbox', () => {
    render(<Harness />)
    expect(screen.getByRole('dialog', { name: 'Search' })).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-controls', 'k-res')
    expect(screen.getByRole('listbox', { name: 'Results' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('3 results')
  })

  it('bolds what matched', () => {
    render(<Harness />)
    const option = screen.getAllByRole('option')[0]
    expect(option.querySelector('b')).toHaveTextContent('Eth')
  })

  it('arrows move the active row and Enter opens it in place with its next step', () => {
    render(<Harness />)
    const box = screen.getByRole('combobox')
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(box).toHaveAttribute('aria-activedescendant', 'k-1')
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    expect(box).toHaveAttribute('aria-activedescendant', 'k-2')
    fireEvent.keyDown(box, { key: 'Enter' })
    const open = screen.getAllByRole('option')[2]
    expect(open).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Ethel Park is in Grade 8 B.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take a payment' })).toBeInTheDocument()
  })

  it('a click picks a row too', () => {
    render(<Harness />)
    fireEvent.click(screen.getAllByRole('option')[0])
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('typing clears the active row; the hint shows only while empty', () => {
    render(<Harness />)
    const box = screen.getByRole('combobox')
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.change(box, { target: { value: '' } })
    expect(box).not.toHaveAttribute('aria-activedescendant')
    expect(screen.getByText('Try a name')).toBeInTheDocument()
  })

  it('Escape and the scrim close it', () => {
    const onClose = vi.fn()
    const { container } = render(<Harness onClose={onClose} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(container.ownerDocument.querySelector('[aria-hidden="true"].fixed')!)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('the phone sheet has Cancel and no scrim; the start token clears', () => {
    const onCancel = vi.fn(), onClear = vi.fn()
    render(
      <SearchSurface sheet onClose={onCancel}>
        <SearchField sheet query="" onQuery={() => {}} hint="Try a name" listId="r" token="In invoices" onClearToken={onClear} onCancel={onCancel} />
      </SearchSurface>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Search everything' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onClear).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-dock-hides', 'true')
  })

  it('says what it looked for when nothing matches', () => {
    render(<SearchNone line="Nothing matches “Zed”." hint="Try a first name or a student ID." />)
    expect(screen.getByText('Try a first name or a student ID.')).toBeInTheDocument()
  })

  it('puts the caret in the field, marks the arrowed row selected, masks the field, and hands focus back', () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()
    const { unmount } = render(<Harness />)
    const box = screen.getByRole('combobox')
    expect(document.activeElement).toBe(box)
    expect(box).toHaveAttribute('data-clarity-mask', 'true')
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it('keeps the caret in the field after a frame when a start token shows', async () => {
    render(
      <SearchSurface onClose={() => {}}>
        <SearchField query="" onQuery={() => {}} hint="Try a name" listId="r" token="In invoices" onClearToken={() => {}} />
      </SearchSurface>,
    )
    await act(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))))
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('calls one option selected: the arrowed row over the open one', () => {
    render(<Harness />)
    fireEvent.click(screen.getAllByRole('option')[0])
    const box = screen.getByRole('combobox')
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    const selected = screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'true')
    expect(selected.map((o) => o.id)).toEqual(['k-1'])
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('data-open', 'true')
  })
})
