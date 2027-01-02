import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { expectAccessible } from '../../__tests__/a11y-check'
import { IdCard } from '../../../school-paper'
import { PaperChoice, PaperList, PaperListRow, PaperPrint, PaperSides } from '../PaperControls'
import { PaperLayout, PaperSide } from '../PaperLayout'
import { CARD_SHEET, PaperSheet, SheetPager, mirrorRows } from '../PaperSheet'

beforeAll(async () => {
  await initI18n('en')
})

const brand = { name: { en: 'Alder Ridge School' }, color: '#1d3a6e', monogram: 'AR', crest: 'shield' as const, template: 'tall' as const }

describe('mirrorRows', () => {
  it('runs each row right to left, the way a long-edge back prints', () => {
    expect(mirrorRows([0, 1, 2, 3, 4, 5, 6, 7, 8], 3)).toEqual([2, 1, 0, 5, 4, 3, 8, 7, 6])
    expect(mirrorRows(['a', 'b', 'c', 'd'], 3)).toEqual(['c', 'b', 'a', 'd'])
  })
})

describe('PaperSheet', () => {
  it('is one image with its own label, at the print layout scaled for the device', () => {
    render(
      <PaperSheet device="desktop" label="Sheet 1, fronts: Lucas Hill">
        {[<span key="a">a</span>, <span key="b">b</span>]}
      </PaperSheet>,
    )
    const sheet = screen.getByRole('img', { name: 'Sheet 1, fronts: Lucas Hill' })
    expect(sheet.style.width).toBe(`${CARD_SHEET.width}px`)
    expect(sheet.style.transform).toBe('scale(0.6)')
    expect(sheet.children).toHaveLength(2)
  })

  it('turns every slot over once when the backs show', () => {
    const animate = vi.fn(() => ({ cancel: vi.fn() }))
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true })
    const { rerender } = render(<PaperSheet device="ipad" label="s">{[<i key="1" />, <i key="2" />]}</PaperSheet>)
    expect(animate).not.toHaveBeenCalled()
    rerender(<PaperSheet device="ipad" label="s" back>{[<i key="1" />, <i key="2" />]}</PaperSheet>)
    expect(animate).toHaveBeenCalledTimes(2)
    expect(animate.mock.calls[0]![0]).toEqual([{ transform: 'scaleX(.2)', opacity: 0.2 }, { transform: 'none', opacity: 1 }])
    delete (HTMLElement.prototype as { animate?: unknown }).animate
  })
})

describe('SheetPager', () => {
  it('keeps the circle at the first sheet, said unavailable, and moves on the other', () => {
    const next = vi.fn()
    const prev = vi.fn()
    render(<SheetPager label="Sheet 1 of 2 · Lucas to James" previousLabel="Previous sheet" nextLabel="Next sheet" first onPrevious={prev} onNext={next} />)
    fireEvent.click(screen.getByRole('button', { name: 'Previous sheet' }))
    expect(prev).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Previous sheet' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Next sheet' }))
    expect(next).toHaveBeenCalledOnce()
  })
})

describe('PaperSides', () => {
  it('is a radio group the arrows move', () => {
    const onChange = vi.fn()
    render(
      <PaperSides
        device="desktop"
        aria-label="Side"
        value="front"
        onChange={onChange}
        options={[
          { value: 'front', label: 'Fronts' },
          { value: 'back', label: 'Backs' },
        ]}
      />,
    )
    expect(screen.getByRole('radio', { name: 'Fronts' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Fronts' }).className).toContain('bg-[rgb(var(--segment-selected))]')
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Side' }), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('back')
  })
})

describe('PaperPrint', () => {
  it('names what it makes; offline it stays, says why and does nothing', () => {
    const onPrint = vi.fn()
    render(<PaperPrint device="desktop" label="Print 18 cards · 2 sheets" icon={null} note="Opens a PDF to print or save." unavailable="Making the cards needs the internet." onPrint={onPrint} />)
    const button = screen.getByRole('button', { name: 'Print 18 cards · 2 sheets' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Making the cards needs the internet.')
    fireEvent.click(button)
    expect(onPrint).not.toHaveBeenCalled()
  })
})

describe('IdCard on a sheet', () => {
  it('draws the school crest shape and the initials in an empty photo box', () => {
    const { container } = render(<IdCard brand={brand} kind="student" name="Lucas Hill" photoInitials side="front" />)
    expect(container.querySelector('.sp-crest path')).not.toBeNull()
    expect(screen.getByRole('img', { name: 'No photo yet' }).textContent).toBe('LH')
  })

  it('keeps the labelled empty box without the initials', () => {
    render(<IdCard brand={brand} kind="student" name="Nora Wright" side="front" />)
    expect(screen.getByTestId('sp-photo-box')).toHaveTextContent('Photo')
  })
})

describe('the layout', () => {
  it('passes the accessibility rules', async () => {
    const { container } = render(
      <PaperLayout
        device="desktop"
        main={<PaperSheet device="desktop" label="Sheet 1, fronts">{[<span key="a" />]}</PaperSheet>}
        side={
          <PaperSide device="desktop" lead={<p>18 cards on 2 sheets.</p>}>
            <PaperChoice device="desktop" label="Who" value="all" options={[{ value: 'all', label: 'All 18 students' }, { value: 'some', label: 'Choose students' }]} />
            <PaperPrint device="desktop" label="Print 18 cards" icon={null} note="Opens a PDF to print or save." />
            <PaperList title="No photo yet">
              <PaperListRow lead={null} title="Nora Wright" sub="ID 2021-5592 · prints an empty photo box" />
            </PaperList>
          </PaperSide>
        }
      />,
    )
    expect(screen.getByRole('button', { name: 'All 18 students' })).toHaveAttribute('aria-pressed', 'true')
    await expectAccessible(container)
  })
})
