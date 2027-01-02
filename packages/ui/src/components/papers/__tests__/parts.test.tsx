import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { boxOf, edgesFor, kindOf, listKinds, List, Preview, registerKind, Row, Shelf, Tile, type Face } from '..'

const page = { small: '/files/birth-small.webp', large: '/files/birth.webp' }
const ready: Face = { is: 'ready', pages: [page] }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('reading', () => {
  it('runs the reading veil once over t seconds, as the Bring-in screen does', () => {
    const { container } = render(<Tile kind="birth" face={{ is: 'reading', progress: 0, pages: [page] }} size={{ h: 140 }} name="Birth certificate" run t={1.7} />)
    const leaf = container.querySelector<HTMLElement>('.ed-leaf.real.read.run')
    expect(leaf).not.toBeNull()
    expect(leaf?.style.getPropertyValue('--ed-t')).toBe('1.7s')
    const still = render(<Preview kind="birth" face={{ is: 'reading', progress: 0, pages: [page] }} size={{ h: 140 }} />).container.querySelector<HTMLElement>('.ed-leaf.real')
    expect(still?.classList.contains('run')).toBe(false)
    expect(still?.style.getPropertyValue('--ed-t')).toBe('')
  })
})

describe('document kinds', () => {
  it('knows every kind the design draws, each with an outline', () => {
    const ids = listKinds().map((k) => k.id)
    expect(ids).toEqual(expect.arrayContaining(['birth', 'idcard', 'issued', 'invoice', 'receipt', 'statement', 'handbook', 'photo', 'other']))
    for (const id of ids) {
      const { container } = render(<Preview kind={id} face={{ is: 'blank' }} size={{ h: 120 }} />)
      expect(container.querySelector('.ed-leaf.blank svg')?.innerHTML.length, id).toBeGreaterThan(0)
    }
  })

  it('a new kind is one entry that borrows an outline until one is drawn', () => {
    registerKind('transcript', 'page', 'issued', 'the term', { outline: 'issued' })
    const { container } = render(<Preview kind="transcript" face={{ is: 'blank' }} size={{ h: 100 }} />)
    const issued = render(<Preview kind="issued" face={{ is: 'blank' }} size={{ h: 100 }} />).container
    expect(container.querySelector('svg')?.innerHTML).toBe(issued.querySelector('svg')?.innerHTML)
  })

  it('an unknown kind shows as "other", never a broken part', () => {
    expect(kindOf('nope').id).toBe('other')
  })

  it('sizes from one side and the shape', () => {
    expect(boxOf('birth', { h: 176 })).toEqual({ w: 136, h: 176 })
    expect(boxOf('idcard', { w: 160 })).toEqual({ w: 160, h: 101 })
  })
})

describe('Preview', () => {
  it('filled shows the page picture; blank shows only the outline', () => {
    const filled = render(<Preview kind="birth" face={ready} size={{ h: 176 }} />).container
    expect(filled.querySelector('.ed-leaf.real img')?.getAttribute('src')).toBe(page.small)
    const empty = render(<Preview kind="birth" face={{ is: 'blank' }} size={{ h: 176 }} />).container
    expect(empty.querySelector('img')).toBeNull()
  })

  it('a private document sends no picture at all', () => {
    const { container } = render(<Preview kind="birth" face={{ is: 'private' }} size={{ h: 176 }} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.ed-leaf.shut')).not.toBeNull()
  })

  it('reading clears the page from the top as it goes', () => {
    const { container } = render(<Preview kind="birth" face={{ is: 'reading', progress: 40, pages: [page] }} size={{ h: 176 }} />)
    expect(container.querySelector<HTMLElement>('.ed-leaf.read .ed-veil')?.style.top).toBe('40%')
  })

  it('shows the photo as it was taken only when asked', () => {
    const taken = { small: '/files/taken.webp' }
    const face: Face = { is: 'ready', pages: [page], taken }
    expect(render(<Preview kind="photo" face={face} size={{ h: 100 }} />).container.querySelector('img')?.getAttribute('src')).toBe(page.small)
    expect(render(<Preview kind="photo" face={face} size={{ h: 100 }} asTaken />).container.querySelector('img')?.getAttribute('src')).toBe(taken.small)
  })

  it('one paper has no edge, two have one, more have two', () => {
    expect([1, 2, 3, 40].map(edgesFor)).toEqual([0, 1, 2, 2])
    const one = render(<Preview kind="issued" face={ready} size={{ h: 100 }} count={1} />).container
    expect(one.querySelector('.ed-pile')).toBeNull()
    const many = render(<Preview kind="issued" face={ready} size={{ h: 100 }} count={17} loose />).container
    expect(many.querySelectorAll('.ed-pile.loose > .ed-back')).toHaveLength(2)
  })
})

describe('Tile and Row', () => {
  it('a blank tile is an add control and says so', async () => {
    const onAdd = vi.fn()
    render(<Tile kind="birth" face={{ is: 'blank' }} size={{ h: 140 }} name="Birth certificate" line="From the county" onAdd={onAdd} />)
    const add = screen.getByRole('button', { name: 'Add: Birth certificate. From the county' })
    await userEvent.click(add)
    expect(onAdd).toHaveBeenCalledOnce()
  })

  it('a filled tile opens, with its status read out', async () => {
    const onOpen = vi.fn()
    render(<Tile kind="idcard" face={ready} size={{ w: 160 }} name="Student ID" line="Good through Jun 30, 2027" status={{ text: 'Runs out in 6 days', tone: 'warning' }} onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: 'Student ID. Good through Jun 30, 2027. Runs out in 6 days' }))
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('a still tile is shown but is not a control', () => {
    render(<Tile kind="birth" face={{ is: 'blank' }} size={{ h: 140 }} name="Birth certificate" still />)
    expect(screen.getByRole('button', { name: 'Birth certificate' })).toBeDisabled()
  })

  it('a row has no picture unless asked', () => {
    const plain = render(<Row kind="invoice" face={ready} name="January" end="$1,250.00" />).container
    expect(plain.querySelector('.ed-win')).toBeNull()
    const pic = render(<Row kind="invoice" face={ready} name="January" end="$1,250.00" pic />).container
    expect(pic.querySelector('.ed-win .ed-leaf')).not.toBeNull()
  })

  it('a still row is shown but is not a control', () => {
    render(<Row kind="form" face={ready} name="Papers" line="Teaching license" still />)
    expect(screen.getByRole('button', { name: 'Papers Teaching license' })).toBeDisabled()
  })

  it('a shelf and a list pass the accessibility check', async () => {
    const { container } = render(
      <div>
        <Shelf label="Papers">
          <Tile kind="birth" face={ready} size={{ h: 140 }} name="Birth certificate" />
          <Tile kind="records" face={{ is: 'blank' }} size={{ h: 140 }} name="School records" />
        </Shelf>
        <List label="Bills">
          <Row kind="invoice" face={ready} name="January" end="$1,250.00" />
        </List>
      </div>,
    )
    expect(await axeViolations(container)).toEqual([])
  })
})
