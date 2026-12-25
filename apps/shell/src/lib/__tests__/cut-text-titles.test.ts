import { afterEach, describe, expect, it } from 'vitest'
import { installCutTextTitles } from '../cut-text-titles'

function line(text: string, scroll: number, client: number, title?: string) {
  const el = document.createElement('span')
  el.style.textOverflow = 'ellipsis'
  el.textContent = text
  if (title) el.title = title
  Object.defineProperties(el, { scrollWidth: { value: scroll, configurable: true }, clientWidth: { value: client, configurable: true } })
  document.body.append(el)
  return el
}
const point = (el: Element) => el.dispatchEvent(new Event('pointerover', { bubbles: true }))

describe('cut text titles', () => {
  const off = installCutTextTitles()
  afterEach(() => { document.body.innerHTML = '' })

  it('gives a cut name its full text, and takes it away once it fits', () => {
    const el = line('Alexandria-Marguerite Johnson', 200, 120)
    point(el)
    expect(el.title).toBe('Alexandria-Marguerite Johnson')
    Object.defineProperty(el, 'clientWidth', { value: 240, configurable: true })
    point(el)
    expect(el.hasAttribute('title')).toBe(false)
  })

  it('leaves text that fits, and a title the page wrote, alone', () => {
    const fits = line('Ann Lee', 80, 120)
    const titled = line('Grade 10 B Mathematics', 200, 120, 'Room 4')
    point(fits)
    point(titled)
    expect(fits.hasAttribute('title')).toBe(false)
    expect(titled.title).toBe('Room 4')
    off()
  })
})
