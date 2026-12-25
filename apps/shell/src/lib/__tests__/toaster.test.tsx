/**
 * The toaster's place (#976 QA P2): toasts covered the mark sheet's Save and
 * drawer footers at the bottom right; they now come in at the top — top
 * right on a tablet or desktop, top centre on a phone.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Toaster, toast } from 'sonner'
import { TOAST_TOP_SAFE, toasterPlacement } from '../toaster'

afterEach(() => {
  cleanup()
  toast.dismiss()
})

describe('toasterPlacement', () => {
  it('is top right on a tablet and a desktop, never at the bottom', () => {
    expect(toasterPlacement('desktop')).toEqual({ position: 'top-right' })
    expect(toasterPlacement('tablet')).toEqual({ position: 'top-right' })
  })

  it('is top centre on a phone, below the status bar', () => {
    expect(toasterPlacement('phone')).toEqual({ position: 'top-center', offset: { top: TOAST_TOP_SAFE }, mobileOffset: { top: TOAST_TOP_SAFE } })
  })

  it.each(['phone', 'tablet', 'desktop'] as const)('puts a %s toast at the top of the screen', async (bp) => {
    render(<Toaster {...toasterPlacement(bp)} />)
    act(() => {
      toast.success('Saved')
    })
    await screen.findByText('Saved')
    const list = document.querySelector('[data-sonner-toaster]')
    expect(list?.getAttribute('data-y-position')).toBe('top')
    expect(list?.getAttribute('data-x-position')).toBe(bp === 'phone' ? 'center' : 'right')
  })
})
