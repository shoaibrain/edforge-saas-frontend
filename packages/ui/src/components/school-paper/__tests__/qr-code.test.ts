/**
 * The QR encoder used for the authenticator setup link. The expected grid was
 * read back by an independent QR reader when it was written; any change to it
 * means the encoder changed.
 */

import { describe, expect, it } from 'vitest'
import { qrModules } from '../qr-code'

const rows = (grid: boolean[][]) => grid.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''))

describe('qrModules', () => {
  it('encodes a short text as the expected version 1 symbol', () => {
    expect(rows(qrModules('HELLO WORLD')!)).toEqual([
      '111111101100101111111',
      '100000100001001000001',
      '101110100101001011101',
      '101110101001001011101',
      '101110101110101011101',
      '100000101001001000001',
      '111111101010101111111',
      '000000001001100000000',
      '100010111111011111001',
      '000100001011100001111',
      '001111110011011010010',
      '111110001100010000000',
      '111110101010101100110',
      '000000001010111101011',
      '111111101110101011010',
      '100000100101110110011',
      '101110101101011000110',
      '101110100100100011011',
      '101110100111000111000',
      '100000100001010000000',
      '111111101111111110101',
    ])
  })

  it.each([
    [1, 14],
    [2, 15],
    [7, 122],
    [8, 123],
    [10, 213],
  ])('picks version %i for %i bytes', (version, length) => {
    expect(qrModules('x'.repeat(length))).toHaveLength(version * 4 + 17)
  })

  it('draws the three finder patterns and the dark module', () => {
    const grid = qrModules('otpauth://totp/EdForge:a%40b.c?secret=JBSWY3DPEHPK3PXP&issuer=EdForge')!
    const size = grid.length
    const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']
    const at = (x: number, y: number) => grid.slice(y, y + 7).map((row) => row.slice(x, x + 7).map((d) => (d ? '1' : '0')).join(''))
    expect(at(0, 0)).toEqual(finder)
    expect(at(size - 7, 0)).toEqual(finder)
    expect(at(0, size - 7)).toEqual(finder)
    expect(grid[size - 8][8]).toBe(true)
  })

  it('counts bytes, not characters, for non-Latin text', () => {
    expect(qrModules('नेपाली')).toHaveLength(25)
    expect(qrModules('न'.repeat(72))).toBeNull()
  })

  it('returns null for text longer than version 10 holds', () => {
    expect(qrModules('x'.repeat(214))).toBeNull()
  })
})
