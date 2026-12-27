import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { Spread, Tile, type Face, type SpreadGroup, type SpreadItem } from '..'

const face: Face = { is: 'ready', pages: [{ small: '/files/card-small.webp' }] }
const names = ['Ethan Carter', 'Anna Carter', 'Penelope Cooper', 'Ryan Bennett', 'Chloe Greene', 'Brady Miller', 'Nina Turner', 'Kyle Rivera', 'Grace Sullivan', 'Dylan Brooks', 'Susanna Lindgren', 'Philip Anderson', 'Summer Porter', 'Andrew Morales']
const item = (n: string, i: number): SpreadItem => ({ id: `r${i}`, kind: 'issued', face, name: n, line: 'Published Dec 4' })
const big: SpreadGroup[] = [{ name: '9 A', items: names.slice(0, 7).map(item) }, { name: '9 B', items: names.slice(7).map((n, i) => item(n, i + 7)) }]

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('min-width: 1024px'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
})
afterEach(() => vi.unstubAllGlobals())

function Harness({ groups, onOpen }: { groups: SpreadGroup[]; onOpen?(x: SpreadItem, all: SpreadItem[]): void }) {
  const [open, setOpen] = useState(false)
  return (
    <div id="home">
      <Tile kind="issued" face={face} count={9} size={{ h: 140 }} name="Fall report cards" onOpen={() => setOpen(true)} />
      {open ? <Spread title="Fall report cards" meta="Grade 9" groups={groups} from={() => document.querySelector<HTMLElement>('#home .ed-doc')} onOpen={onOpen} onClose={() => setOpen(false)} /> : null}
    </div>
  )
}

describe('Spread', () => {
  it('lays every paper out by group and opens the one chosen with the whole set', async () => {
    const u = userEvent.setup()
    const onOpen = vi.fn()
    render(<Harness groups={big} onOpen={onOpen} />)
    await u.click(screen.getByRole('button', { name: 'Fall report cards' }))
    const dialog = screen.getByRole('dialog', { name: 'Fall report cards' })
    expect(within(dialog).getByRole('heading', { name: '9 A 7' })).toBeInTheDocument()
    expect(within(dialog).getByRole('region', { name: '9 B' })).toBeInTheDocument()
    expect(dialog.querySelectorAll('.ed-doc')).toHaveLength(14)
    expect(await axeViolations(dialog)).toEqual([])
    await u.click(within(dialog).getByRole('button', { name: /^Kyle Rivera/ }))
    expect(onOpen.mock.calls[0][0].name).toBe('Kyle Rivera')
    expect(onOpen.mock.calls[0][1]).toHaveLength(14)
  })

  it('finds by name past a dozen, hides empty groups, and says when no one matches', async () => {
    const u = userEvent.setup()
    render(<Harness groups={big} />)
    await u.click(screen.getByRole('button', { name: 'Fall report cards' }))
    const find = screen.getByRole('searchbox', { name: 'Find by name' })
    const shown = () => [...document.querySelectorAll<HTMLButtonElement>('.ed-spread .ed-doc')].filter((d) => !d.hidden).map((d) => d.querySelector('b')?.textContent)
    await u.type(find, 'grace')
    expect(shown()).toEqual(['Grace Sullivan'])
    expect(document.querySelector('.ed-laid section[aria-label="9 A"]')).toHaveAttribute('hidden')
    expect(screen.getByText('No one by that name here.')).toHaveAttribute('hidden')
    await u.clear(find)
    await u.type(find, 'zzz')
    expect(shown()).toEqual([])
    expect(screen.getByText('No one by that name here.')).not.toHaveAttribute('hidden')
    await u.clear(find)
    expect(shown()).toHaveLength(14)
  })

  it('has no find for a dozen or fewer, and Escape gives focus back to the stack', async () => {
    const u = userEvent.setup()
    render(<Harness groups={[{ items: names.slice(0, 6).map(item) }]} />)
    await u.click(screen.getByRole('button', { name: 'Fall report cards' }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.getByRole('dialog').querySelector('h2')).toBeNull()
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Fall report cards' })).toHaveFocus()
  })
})
