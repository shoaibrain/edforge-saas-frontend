/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * The check code on a printed paper. The expected grid for a check address was read back with OpenCV 5.1's QR
 * reader (one module of margin, at 5 to 10 pixels a module) when it was written.
 */
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { CheckCode } from '../CheckCode'
import { checkAddress, standInModules } from '../check-code'
import { qrModules } from '../qr-code'

const URL = 'https://school.example/verify/FwF8JlMaLNy02K35uDNHfkf7J8Rszi0z4JxT3PzPmhD'
const rows = (grid: boolean[][]) => grid.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''))

describe('checkAddress', () => {
  it('leads to the public check page for the token', () => {
    expect(checkAddress('https://school.example/', 'a b/c')).toBe('https://school.example/verify/a%20b%2Fc')
  })
})

describe('CheckCode', () => {
  it('encodes the check address as a version 5 symbol', () => {
    expect(rows(qrModules(URL)!)).toEqual([
      '1111111000110011011011100010101111111',
      '1000001000100010101101100011101000001',
      '1011101011100111001111111010001011101',
      '1011101011000111100110101111001011101',
      '1011101010110011001101110110101011101',
      '1000001010101110101001001101001000001',
      '1111111010101010101010101010101111111',
      '0000000010000010000111010000100000000',
      '1011111001011111001010100110101111100',
      '0011000001110011110001111100100101010',
      '1101101100000010011010001001001010111',
      '0010000010111100101001000000010101001',
      '0100101010101000110000100111011110111',
      '0101000001110110011010010100000100010',
      '0000101010110111110010000001000111001',
      '1111110011111011011111010011110110010',
      '0001011000000100100001110100111010100',
      '0100100111011111011010100011100100010',
      '1110001100010101100101001001001000011',
      '1110000110110001001111101011010010001',
      '0100011001010011100110111110011010100',
      '1011010001111110101111011000100001001',
      '0111111001010111001001000001111111011',
      '0011000001111000100111000000100110000',
      '0101111010100110001000100110101000101',
      '1101100001011111110001010110010100000',
      '1001101001100110000000101011000010011',
      '1011100001110010100011011010001110011',
      '1010101000111100010000111110111111000',
      '0000000010100001111010110111100011010',
      '1111111000110111010011101100101010101',
      '1000001011000111111111100000100011001',
      '1011101011011100100100111101111110101',
      '1011101011110111001010000010111010001',
      '1011101011111101101001001000100001011',
      '1000001001000101000001100001011010001',
      '1111111010100101000100001110010011011',
    ])
  })

  it('draws the code with a module of margin, hidden from screen readers, with its line under it', () => {
    const { container, getByText } = render(<CheckCode url={URL} caption="Scan to check this paper is real" />)
    const svg = container.querySelector('svg.sp-qr')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('viewBox', '-1 -1 39 39')
    expect(getByText('Scan to check this paper is real').closest('.sp-check')).toBe(container.firstChild)
  })

  it('draws the stand-in on a preview: a version 1 grid with three finders, the same for the same seed', () => {
    const grid = standInModules(11)
    expect(grid).toHaveLength(21)
    expect(rows(grid)).toEqual(rows(standInModules(11)))
    expect(rows(grid)).not.toEqual(rows(standInModules(23)))
    for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) {
      expect(rows(grid.slice(y, y + 7).map((r) => r.slice(x, x + 7)))).toEqual(['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'])
    }
    const { container } = render(<CheckCode seed={11} caption="Scan to check this paper is real" />)
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '-1 -1 23 23')
  })
})
