import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sweepProbe } from './probes.mjs'

// jsdom lays nothing out and has no innerText, so every element is given a box and its text.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 40))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  Object.defineProperty(document, 'scrollingElement', { configurable: true, value: document.documentElement })
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent ?? ''
    },
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  delete (HTMLElement.prototype as { innerText?: string }).innerText
})

const unnamed = (html: string) => {
  document.body.innerHTML = html
  return (sweepProbe('desktop') as [string, string][]).filter(([rule]) => rule === 'control-without-name').map(([, what]) => what)
}

describe('the sweep’s control-without-name rule', () => {
  it('reads a name given by aria-labelledby', () => {
    expect(unnamed('<a href="/students" class="over" aria-labelledby="s"></a><h2 id="s">412 of 438 students are in</h2>')).toEqual([])
  })

  it('still finds a control whose label is missing or empty', () => {
    expect(unnamed('<a href="/a" class="bare"></a><a href="/b" class="gone" aria-labelledby="nothing"></a><button class="blank" aria-labelledby="e"></button><span id="e"> </span>')).toEqual(['bare', 'gone', 'blank'])
  })
})
