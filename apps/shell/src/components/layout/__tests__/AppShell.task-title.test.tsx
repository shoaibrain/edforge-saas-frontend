/**
 * The task bar's title when a page names nothing (FS-8): the page's own h1,
 * read once the lazily loaded page has drawn it, never the bar's own h1.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { usePageHeading } from '../AppShell'

afterEach(() => document.getElementById('main-content')?.remove())

describe('usePageHeading', () => {
  it('reads an h1 the page draws after the shell mounted, skipping the task bar', async () => {
    const pane = document.createElement('main')
    pane.id = 'main-content'
    pane.innerHTML = '<header data-task-bar="phone"><h1></h1></header>'
    document.body.appendChild(pane)
    const { result } = renderHook(() => usePageHeading(true))
    expect(result.current).toBe('')
    act(() => {
      pane.insertAdjacentHTML('beforeend', '<section><h1>Add staff</h1></section>')
    })
    await waitFor(() => expect(result.current).toBe('Add staff'))
  })

  it('stays empty when the page named the task', () => {
    const pane = document.createElement('main')
    pane.id = 'main-content'
    pane.innerHTML = '<h1>Add staff</h1>'
    document.body.appendChild(pane)
    expect(renderHook(() => usePageHeading(false)).result.current).toBe('')
  })
})
