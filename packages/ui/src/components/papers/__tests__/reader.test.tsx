import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { Facts, Question, Reader, Tile, type Face, type ReaderDoc } from '..'

const page = (n: number) => ({ small: `/files/p${n}-small.webp`, large: `/files/p${n}.webp` })
const one: Face = { is: 'ready', pages: [page(1)] }
let phone = false

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  phone = false
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px') ? phone : q.includes('min-width: 1024px') ? !phone : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
})
afterEach(() => vi.unstubAllGlobals())
// jsdom lays nothing out; the reader keeps Tab among what is shown, as the kit does with offsetParent.
Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.closest('[hidden]') ? null : this.parentElement } })

function Harness({ docs, onMove, onDownload }: { docs: ReaderDoc[]; onMove?(n: number): void; onDownload?(d: ReaderDoc): void }) {
  const [open, setOpen] = useState(false)
  return (
    <div id="home">
      <Tile kind={docs[0].kind} face={docs[0].face} size={{ h: 140 }} name={docs[0].title} onOpen={() => setOpen(true)} />
      {open ? <Reader docs={docs} from={() => document.querySelector<HTMLElement>('#home .ed-doc')} onClose={() => setOpen(false)} onMove={onMove} onDownload={onDownload} /> : null}
    </div>
  )
}

describe('Reader', () => {
  it('opens as a dialog named for the paper, with its side, and closes on Escape back to the tile', async () => {
    const u = userEvent.setup()
    const onDownload = vi.fn()
    render(<Harness onDownload={onDownload} docs={[{ kind: 'birth', face: one, title: 'Birth certificate', meta: 'From the county', side: <h2>What was read</h2> }]} />)
    await u.click(screen.getByRole('button', { name: 'Birth certificate' }))
    const dialog = screen.getByRole('dialog', { name: 'Birth certificate' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveTextContent('From the county')
    expect(screen.getByRole('heading', { name: 'What was read' })).toBeInTheDocument()
    expect(screen.getByLabelText('The document')).toHaveAttribute('tabindex', '0')
    expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull()
    expect(await axeViolations(dialog)).toEqual([])
    await u.click(screen.getByRole('button', { name: 'Download' }))
    expect(onDownload).toHaveBeenCalledTimes(1)
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Birth certificate' })).toHaveFocus()
  })

  it('keeps Tab inside the reader', async () => {
    const u = userEvent.setup()
    render(<Harness docs={[{ kind: 'birth', face: one, title: 'Birth certificate', side: <Facts facts={[['Name', 'Ethan Carter', 'name']]} /> }]} />)
    await u.click(screen.getByRole('button', { name: 'Birth certificate' }))
    const dialog = screen.getByRole('dialog')
    for (let i = 0; i < 6; i++) {
      await u.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
  })

  it('steps through a set with the arrows and the buttons, never past either end', async () => {
    const u = userEvent.setup()
    const onMove = vi.fn()
    const docs = ['Ethan Carter', 'Maya Brooks', 'Noah Kim'].map((n) => ({ kind: 'issued', face: one, title: 'Fall report card', meta: `${n} · Grade 8 B` }))
    render(<Harness docs={docs} onMove={onMove} />)
    await u.click(screen.getByRole('button', { name: 'Fall report card' }))
    const head = () => screen.getByRole('dialog').querySelector('header > div')?.textContent
    expect(head()).toBe('Fall report card1 of 3 · Ethan Carter · Grade 8 B')
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await u.keyboard('{ArrowRight}')
    expect(head()).toBe('Fall report card2 of 3 · Maya Brooks · Grade 8 B')
    await u.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await u.keyboard('{ArrowRight}{ArrowLeft}')
    expect(head()).toBe('Fall report card2 of 3 · Maya Brooks · Grade 8 B')
    expect(onMove.mock.calls.map((c) => c[0])).toEqual([1, 2, 1])
  })

  it('shows a rail of pages for a paper of several pages', async () => {
    const u = userEvent.setup()
    render(<Harness docs={[{ kind: 'handbook', face: { is: 'ready', pages: [page(1), page(2), page(3)] }, title: 'Family handbook' }]} />)
    await u.click(screen.getByRole('button', { name: 'Family handbook' }))
    const rail = screen.getByRole('navigation', { name: 'Pages' })
    expect(rail.querySelectorAll('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByLabelText('The document').children).toHaveLength(3)
  })

  it('on a phone: no rail, a Download icon, and Whole page after coming close to a fact', async () => {
    phone = true
    const u = userEvent.setup()
    render(<Harness docs={[{ kind: 'birth', face: one, title: 'Birth certificate', meta: 'From the county', side: <Facts facts={[['Name', 'Ethan Carter', 'name'], ['Issued by', 'Larimer County']]} /> }]} />)
    await u.click(screen.getByRole('button', { name: 'Birth certificate' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveClass('phone')
    expect(screen.getByRole('button', { name: 'Download' })).toHaveClass('ed-x')
    await u.click(screen.getByRole('button', { name: /Name/ }))
    expect(screen.getByRole('button', { name: /Name/ })).toHaveAttribute('aria-pressed', 'true')
    expect(dialog).toHaveClass('near')
    await u.click(screen.getByRole('button', { name: 'Whole page' }))
    expect(dialog).not.toHaveClass('near')
    expect(screen.getByText('Larimer County').closest('.row')).not.toBeNull()
  })

  it('offers the photo as it was taken when a page was straightened', async () => {
    const u = userEvent.setup()
    render(<Harness docs={[{ kind: 'birth', face: { is: 'ready', pages: [page(1)], taken: page(9) }, title: 'Birth certificate' }]} />)
    await u.click(screen.getByRole('button', { name: 'Birth certificate' }))
    const toggle = screen.getByRole('button', { name: 'See the photo as it was taken' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await u.click(toggle)
    expect(screen.getByRole('button', { name: 'See it straightened' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('The document').querySelector('img')?.getAttribute('src')).toBe('/files/p9-small.webp')
  })
})

describe('Question', () => {
  it('answers with a choice, or with typed words once they are given', async () => {
    const u = userEvent.setup()
    const onAnswer = vi.fn()
    render(<Question title="When was Ethan born?" text="The date is smudged." answers={['March 3, 2013']} other="Something else" field="Date of birth" onAnswer={onAnswer} />)
    await u.click(screen.getByRole('button', { name: 'March 3, 2013' }))
    await u.click(screen.getByRole('button', { name: 'Something else' }))
    const field = screen.getByLabelText('Date of birth')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Something else' })).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Save' }))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    await u.type(field, ' March 4, 2013 {Enter}')
    expect(onAnswer.mock.calls).toEqual([['March 3, 2013'], ['March 4, 2013']])
    act(() => undefined)
  })
})
