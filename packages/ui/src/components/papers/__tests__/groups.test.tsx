import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { Empty, Groups, Sets, Tile, type DocGroup, type Face } from '..'

const ready: Face = { is: 'ready', pages: [{ small: '/files/p.webp' }] }
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, kind: 'receipt', face: ready, name: `Receipt ${i + 1}`, end: `$${i + 1}0.00` }))
const size = () => ({ h: 120 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('Groups', () => {
  it('stands a current group on a shelf, named with its count', () => {
    const g: DocGroup[] = [{ id: 'y27', name: '2026–27', items: items(3) }]
    const { container } = render(<Groups groups={g} size={size} earlier="Earlier years" />)
    expect(container.querySelector('.ed-group > h2')?.textContent).toBe('2026–27 3')
    expect(container.querySelectorAll('.ed-shelf > .ed-doc')).toHaveLength(3)
  })

  it('becomes a list past a dozen', () => {
    const { container } = render(<Groups groups={[{ id: 'a', name: 'Fees', items: items(13) }]} size={size} earlier="Earlier years" />)
    expect(container.querySelector('.ed-shelf')).toBeNull()
    expect(container.querySelectorAll('.ed-list > .ed-line')).toHaveLength(13)
  })

  it('puts finished groups on one line each under one heading, and opens them', async () => {
    const onOpenGroup = vi.fn()
    const g: DocGroup[] = [
      { id: 'y27', name: '2026–27', items: items(2) },
      { id: 'y26', name: '2025–26', note: 'Grade 7', shut: true, items: items(9) },
      { id: 'y25', name: '2024–25', shut: true, items: items(1) },
    ]
    const { container } = render(<Groups groups={g} size={size} earlier="Earlier years" onOpenGroup={onOpenGroup} />)
    const sections = container.querySelectorAll('.ed-group')
    expect(sections).toHaveLength(2)
    expect(sections[1].querySelector('h2')?.textContent).toBe('Earlier years')
    expect(screen.getByRole('button', { name: /2025–26/ }).textContent).toContain('9 papers')
    expect(screen.getByRole('button', { name: /2024–25/ }).textContent).toContain('1 paper')
    await userEvent.click(screen.getByRole('button', { name: /2025–26/ }))
    expect(onOpenGroup).toHaveBeenCalledWith(g[1])
    expect(await axeViolations(container)).toEqual([])
  })

  it('opens a paper with its group', async () => {
    const onOpen = vi.fn()
    const g: DocGroup[] = [{ id: 'y27', name: '2026–27', items: items(2) }]
    render(<Groups groups={g} size={size} earlier="Earlier" onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: 'Receipt 2' }))
    expect(onOpen).toHaveBeenCalledWith(g[0].items[1], g[0])
  })
})

describe('Sets and Empty', () => {
  it('names each grade once over its stacks', () => {
    const { container } = render(
      <Sets sets={[{ id: '8', name: 'Grade 8', items: <Tile kind="issued" face={ready} size={size()} count={17} name="8 A" line="17 ready" /> }]} />,
    )
    expect(container.querySelector('.ed-sets > section > h3')?.textContent).toBe('Grade 8')
    expect(container.querySelector('.ed-sets .ed-shelf .ed-pile')).not.toBeNull()
  })

  it('is a sentence and the real places, never a picture in the middle', () => {
    const { container } = render(
      <Empty title="No papers yet" text="Add what the family already has on paper." places={<Tile kind="birth" face={{ is: 'blank' }} size={size()} name="Birth certificate" />} />,
    )
    const e = container.querySelector('.ed-empty')!
    expect([...e.children].map((c) => c.tagName)).toEqual(['H2', 'P', 'DIV'])
    expect(e.querySelector('.ed-shelf .ed-doc.is-blank')).not.toBeNull()
  })
})
