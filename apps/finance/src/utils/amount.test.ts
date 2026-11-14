import { describe, expect, it } from 'vitest'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput, toPaisa } from './amount'

describe('sanitizeAmountInput', () => {
  it.each([
    ['1234.567', '', '1234.56'],
    ['4100.505', '', '4100.50'],
    ['1234.5', '', '1234.5'],
    ['1234.', '', '1234.'],
    ['.5', '', '.5'],
    ['46,800', '', '46800'],
    ['1,500.25', '', '1500.25'],
    [' 25 ', '', '25'],
    ['', '500', ''],
  ])('keeps %j as %j', (typed, previous, kept) => {
    expect(sanitizeAmountInput(typed, previous)).toBe(kept)
  })

  it.each([
    ['1e5', '1'],
    ['1E5', '1'],
    ['-50', '5'],
    ['+50', '5'],
    ['12a', '12'],
    ['1.2.3', '1.2'],
    ['abc', ''],
    ['Infinity', '9'],
    ['0x10', '0'],
  ])('refuses %j and keeps the field as %j', (typed, previous) => {
    expect(sanitizeAmountInput(typed, previous)).toBe(previous)
  })

  it('reads Devanagari digits as 0–9', () => {
    expect(sanitizeAmountInput('१२३४.५६')).toBe('1234.56')
    expect(sanitizeAmountInput('०.५')).toBe('0.5')
    expect(sanitizeAmountInput('१,२५०')).toBe('1250')
    expect(sanitizeAmountInput('१e५', '7')).toBe('7')
  })

  it('defaults the previous value to empty', () => {
    expect(sanitizeAmountInput('-1')).toBe('')
  })
})

describe('paisa arithmetic', () => {
  it.each([
    [0.1 + 0.2, 30],
    [1.005, 101],
    [4100.5, 410050],
    [-0.1, -10],
    [10_000_000, 1_000_000_000],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('toPaisa(%s) = %s', (amount, paisa) => {
    expect(toPaisa(amount)).toBe(paisa)
  })

  it('rounds a computed remainder to the paisa', () => {
    expect(roundMoney(4100.5 - 0.3)).toBe(4100.2)
    expect(roundMoney(500 - 100.3 - 50.1 - 50.2)).toBe(299.4)
    expect(roundMoney(2.675)).toBe(2.68)
  })
})

describe('parseAmountInput', () => {
  it.each([
    ['4100.5', 4100.5],
    ['4100.50', 4100.5],
    ['.5', 0.5],
    ['0.1', 0.1],
    ['', 0],
    ['.', 0],
    [undefined, 0],
  ])('reads %j as %s', (text, amount) => {
    expect(parseAmountInput(text)).toBe(amount)
  })
})

describe('amountInputValue', () => {
  it.each([
    [4100.5 - 0.3, '4100.2'],
    [0.1 + 0.2, '0.3'],
    [1500, '1500'],
    [0, ''],
    [-5, ''],
    [0.004, ''],
    [Number.NaN, ''],
  ])('prefills %s as %j', (amount, text) => {
    expect(amountInputValue(amount)).toBe(text)
  })

  it('every prefill survives its own sanitiser unchanged', () => {
    for (const amount of [0.3, 4100.2, 1e7, 12.05, 99999.99]) {
      const text = amountInputValue(amount)
      expect(sanitizeAmountInput(text, 'x')).toBe(text)
    }
  })
})
