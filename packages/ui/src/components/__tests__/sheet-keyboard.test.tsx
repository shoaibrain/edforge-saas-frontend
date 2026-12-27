import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Sheet } from '../Sheet'

class FakeViewport extends EventTarget {
  height = 844
  offsetTop = 0
}

function install(vv: FakeViewport) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv })
}

afterEach(() => {
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined })
})

describe('Sheet above the keyboard', () => {
  it('rides on the soft keyboard so its foot stays in sight, and settles when it goes', async () => {
    const vv = new FakeViewport()
    install(vv)
    render(
      <Sheet open onClose={() => {}} title="Ask for leave" footer={<button type="button">Send</button>}>
        <input aria-label="Reason" />
      </Sheet>,
    )
    const sheet = screen.getByRole('dialog').closest('[data-sheet]') ?? document.querySelector('[data-sheet]')!
    expect(sheet).not.toHaveAttribute('data-keyboard')

    act(() => {
      vv.height = 508
      vv.dispatchEvent(new Event('resize'))
    })
    expect(sheet).toHaveAttribute('data-keyboard')
    expect((sheet as HTMLElement).style.getPropertyValue('--sheet-kb')).toBe('336px')

    act(() => {
      vv.height = 844
      vv.dispatchEvent(new Event('resize'))
    })
    expect(sheet).not.toHaveAttribute('data-keyboard')
    await act(async () => {})
  })

  it('moves nothing for a covered strip of 120px or less, as the kit rules (a URL or accessory bar)', async () => {
    const vv = new FakeViewport()
    install(vv)
    render(
      <Sheet open onClose={() => {}} title="Ask for leave" footer={<button type="button">Send</button>}>
        <input aria-label="Reason" />
      </Sheet>,
    )
    const sheet = document.querySelector('[data-sheet]')!
    for (const covered of [60, 120]) {
      act(() => {
        vv.height = 844 - covered
        vv.dispatchEvent(new Event('resize'))
      })
      expect(sheet).not.toHaveAttribute('data-keyboard')
    }
    act(() => {
      vv.height = 844 - 121
      vv.dispatchEvent(new Event('resize'))
    })
    expect(sheet).toHaveAttribute('data-keyboard')
    await act(async () => {})
  })
})
