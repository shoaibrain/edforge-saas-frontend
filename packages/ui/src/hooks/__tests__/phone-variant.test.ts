/**
 * The `phone:` Tailwind variant (packages/theme index.css) and useIsPhone()
 * must agree on every viewport: a phone is one experience upright or on its
 * side, and tablet and desktop keep theirs.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { resetViewport, setPhone } from '../../../../../test-utils/phone'
import { PHONE_LANDSCAPE_QUERY, PHONE_QUERY, useIsPhone } from '../useBreakpoint'

const THEME = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../theme/src/index.css'), 'utf8')

function variantQuery(name: string): string {
  const m = THEME.match(new RegExp(`@custom-variant ${name} \\{\\s*@media ([^{]+)\\{`))
  if (!m) throw new Error(`no @custom-variant ${name}`)
  return m[1].trim()
}

afterEach(() => resetViewport())

describe('phone variant', () => {
  it('is declared with the same queries as useBreakpoint', () => {
    expect(variantQuery('phone')).toBe(PHONE_QUERY)
    expect(variantQuery('phone-landscape')).toBe(PHONE_LANDSCAPE_QUERY)
    // Today's day on a phone, and in a column as narrow as one.
    expect(variantQuery('narrow-day')).toBe(PHONE_QUERY)
    expect(THEME).not.toContain('@custom-variant phone-portrait')
  })

  it.each([
    ['iPhone mini portrait', 375, 812, true],
    ['iPhone portrait', 390, 844, true],
    ['iPhone Plus portrait', 430, 932, true],
    ['small Android portrait', 360, 640, true],
    ['a phone on its side', 727, 400, true],
    ['iPhone mini on its side', 812, 375, true],
    ['iPhone SE on its side', 667, 375, true],
    ['a narrow desktop window', 700, 900, true],
    ['a short narrow window', 700, 480, true],
    ['tablet portrait', 768, 1024, false],
    ['tablet landscape', 1024, 768, false],
    ['desktop', 1440, 900, false],
  ])('%s (%i × %i): CSS %s, the same as useIsPhone()', (_name, width, height, expected) => {
    setPhone({ width, height })
    expect(window.matchMedia(variantQuery('phone')).matches).toBe(expected)
    const { result } = renderHook(() => useIsPhone())
    expect(result.current).toBe(expected)
  })
})
