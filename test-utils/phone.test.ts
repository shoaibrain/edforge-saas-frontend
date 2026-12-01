import { afterEach, describe, expect, it } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useBreakpoint } from '../packages/ui/src/hooks/useBreakpoint'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from './phone'

const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (max-width: 1023px) and (orientation: landscape)'

afterEach(() => resetViewport())

describe('test-utils/phone', () => {
  it('answers the shell breakpoints from one viewport', () => {
    setPhone()
    expect(window.matchMedia(PHONE_QUERY).matches).toBe(true)
    expect(window.matchMedia('(min-width: 1024px)').matches).toBe(false)
    setLandscapePhone()
    expect(window.matchMedia(PHONE_QUERY).matches).toBe(true)
    expect(window.matchMedia('(max-height: 500px) and (orientation: landscape)').matches).toBe(true)
    setDesktop()
    expect(window.matchMedia(PHONE_QUERY).matches).toBe(false)
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false)
  })

  it('a 360 × 740 phone is still a phone', () => {
    setPhone({ width: 360, height: 740 })
    expect(window.matchMedia(PHONE_QUERY).matches).toBe(true)
  })

  it('tells mounted components when the viewport changes', () => {
    setDesktop()
    const { result } = renderHook(() => useBreakpoint())
    expect(result.current).toBe('desktop')
    act(() => setPhone())
    expect(result.current).toBe('phone')
  })
})
