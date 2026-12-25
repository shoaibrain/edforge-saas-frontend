/**
 * A row with a value at large text. The words and the value sit side by side
 * while the space between the row's edges is at least 11rem; narrower than that
 * (in rem, so large text counts) the value goes under the words and is not
 * printed over them. jsdom has no layout, so this pins the classes that do it.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { GroupedList, ListRow } from '..'

afterEach(cleanup)

const classes = (el: Element) => el.className.split(/\s+/)

describe('ListRow with a value', () => {
  it('stacks the value under the words when the row is too narrow for both', () => {
    render(
      <GroupedList>
        <ListRow title="School name" subtitle="As printed" value="Alder Ridge School" />
      </GroupedList>,
    )
    const value = screen.getByText('Alder Ridge School')
    const words = screen.getByText('School name').parentElement!
    const line = value.parentElement!

    expect(words.parentElement).toBe(line)
    expect(classes(line.parentElement!)).toEqual(['@container', 'min-w-0', 'flex-1'])
    expect(classes(line)).toEqual(expect.arrayContaining(['flex', 'flex-col', '@[11rem]:flex-row', '@[11rem]:gap-3']))
    // beside the value, the words never go narrower than their longest word
    expect(classes(words)).toEqual(['min-w-0', '@[11rem]:min-w-min', '@[11rem]:flex-1'])
    // a long value wraps in the room the words leave, never wider than the row
    expect(classes(value)).toEqual(expect.arrayContaining(['min-w-0', 'max-w-full', 'break-words']))
    expect(classes(value)).not.toContain('flex-none')
  })

  it('leaves a row without a value as it was', () => {
    render(
      <GroupedList>
        <ListRow title="Sign-in" subtitle="Password" />
      </GroupedList>,
    )
    const words = screen.getByText('Sign-in').parentElement!

    expect(classes(words)).toEqual(['min-w-0', 'flex-1'])
    expect(classes(words.parentElement!)).not.toContain('@container')
  })
})

describe('ListRow with a status chip', () => {
  it('puts the chip under the words, at its own width, when the row is too narrow for both', () => {
    render(
      <GroupedList>
        <ListRow title="English" subtitle="Grade 8" status={{ tone: 'warning', label: 'No subject' }} />
      </GroupedList>,
    )
    const chip = screen.getByText('No subject')
    const words = screen.getByText('English').parentElement!
    const line = chip.parentElement!

    expect(words.parentElement).toBe(line)
    expect(classes(line)).toEqual(expect.arrayContaining(['flex', 'flex-col', '@[11rem]:flex-row', '@[11rem]:gap-3']))
    // a column would stretch the chip across the row
    expect(classes(chip)).toEqual(expect.arrayContaining(['self-start', '@[11rem]:self-center']))
  })
})
