// @vitest-environment node
import type { Page } from '@playwright/test'
import { describe, expect, it, vi } from 'vitest'
import { scrollToCentre } from './common'

const pageWith = (element: Element | null) =>
  ({
    locator: () => ({
      first: () => ({
        evaluate: async (run: (el: Element) => void) => {
          if (!element) throw new Error('Timeout 5000ms exceeded')
          run(element)
        },
      }),
    }),
  }) as unknown as Page

describe('a scroll step', () => {
  it('centres the element it names', async () => {
    const scrollIntoView = vi.fn()
    await scrollToCentre(pageWith({ scrollIntoView } as unknown as Element), '.st-marks')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
  })

  it('fails the capture when nothing matches', async () => {
    await expect(scrollToCentre(pageWith(null), '.st-marks')).rejects.toThrow()
  })
})
