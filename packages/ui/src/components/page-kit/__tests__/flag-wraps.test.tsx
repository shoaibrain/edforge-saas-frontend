/**
 * A Pulse flag with a long sentence, such as the fee page's "12 grades with no
 * tuition fee (Grade 1, Grade 2, ...)", wraps inside its card instead of being
 * cut at the edge. jsdom has no layout, so this pins the classes that do it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Flag } from '../Pulse'

afterEach(cleanup)

const classes = (el: Element) => el.className.split(/\s+/)

describe('Pulse flag', () => {
  it.each([
    ['a button', undefined],
    ['a link', '/finance'],
  ])('as %s, wraps a long sentence and grows with it', (_name, href) => {
    render(<Flag tone="orange" count={12} label="grades with no tuition fee" href={href} onClick={vi.fn()} />)
    const flag = screen.getByRole(href ? 'link' : 'button')

    expect(classes(flag)).not.toContain('whitespace-nowrap')
    expect(classes(flag)).toEqual(expect.arrayContaining(['max-w-full', 'text-start', 'min-h-8.5', 'touch:min-h-11']))
    // a fixed height would cut the second line
    expect(classes(flag)).not.toContain('h-8.5')
    expect(classes(flag)).not.toContain('touch:h-11')
  })
})
