/**
 * The `phone-portrait:` Tailwind variant (packages/theme index.css) and
 * useIsPhonePortrait() must agree on every viewport: the #756 sizes use the
 * variant, and phone landscape, tablet and desktop must keep theirs (§6.8).
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { resetViewport, setPhone } from '../../../../../test-utils/phone'
import { PHONE_LANDSCAPE_QUERY, PHONE_QUERY, useIsPhonePortrait } from '../useBreakpoint'

const THEME = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../theme/src/index.css'), 'utf8')

function variantQuery(name: string): string {
  const m = THEME.match(new RegExp(`@custom-variant ${name} \\{\\s*@media ([^{]+)\\{`))
  if (!m) throw new Error(`no @custom-variant ${name}`)
  return m[1].trim()
}

afterEach(() => resetViewport())

describe('phone-portrait variant', () => {
  it('is declared next to phone and phone-landscape', () => {
    expect(variantQuery('phone')).toBe(PHONE_QUERY)
    expect(variantQuery('phone-landscape')).toBe(PHONE_LANDSCAPE_QUERY)
    expect(variantQuery('phone-portrait')).toBe('(max-width: 767px) and (orientation: portrait), (max-width: 767px) and (min-height: 501px)')
  })

  it.each([
    ['iPhone mini portrait', 375, 812, true],
    ['iPhone portrait', 390, 844, true],
    ['iPhone Plus portrait', 430, 932, true],
    ['small Android portrait', 360, 640, true],
    ['a phone on its side', 727, 400, false],
    ['iPhone mini on its side', 812, 375, false],
    ['iPhone SE on its side', 667, 375, false],
    ['a narrow desktop window', 700, 900, true],
    ['a short narrow window', 700, 480, false],
    ['tablet portrait', 768, 1024, false],
    ['tablet landscape', 1024, 768, false],
    ['desktop', 1440, 900, false],
  ])('%s (%i × %i): CSS %s, the same as useIsPhonePortrait()', (_name, width, height, expected) => {
    setPhone({ width, height })
    expect(window.matchMedia(variantQuery('phone-portrait')).matches).toBe(expected)
    const { result } = renderHook(() => useIsPhonePortrait())
    expect(result.current).toBe(expected)
  })
})
