import { describe, it, expect } from 'vitest'
import { amountInWords } from '../amount-in-words'

describe('amountInWords (Indian numbering — crore/lakh)', () => {
  it('handles zero', () => {
    expect(amountInWords(0)).toBe('Zero Rupees Only')
  })

  it('spells 1–19 directly', () => {
    expect(amountInWords(1)).toBe('One Rupee Only')
    expect(amountInWords(13)).toBe('Thirteen Rupees Only')
    expect(amountInWords(19)).toBe('Nineteen Rupees Only')
  })

  it('composes tens and ones', () => {
    expect(amountInWords(20)).toBe('Twenty Rupees Only')
    expect(amountInWords(47)).toBe('Forty Seven Rupees Only')
    expect(amountInWords(99)).toBe('Ninety Nine Rupees Only')
  })

  it('composes hundreds', () => {
    expect(amountInWords(100)).toBe('One Hundred Rupees Only')
    expect(amountInWords(305)).toBe('Three Hundred Five Rupees Only')
    expect(amountInWords(999)).toBe('Nine Hundred Ninety Nine Rupees Only')
  })

  it('composes thousands', () => {
    expect(amountInWords(1_000)).toBe('One Thousand Rupees Only')
    expect(amountInWords(8_900)).toBe('Eight Thousand Nine Hundred Rupees Only')
    expect(amountInWords(20_000)).toBe('Twenty Thousand Rupees Only')
    expect(amountInWords(99_999)).toBe('Ninety Nine Thousand Nine Hundred Ninety Nine Rupees Only')
  })

  it('uses lakh, not hundred-thousand', () => {
    expect(amountInWords(100_000)).toBe('One Lakh Rupees Only')
    expect(amountInWords(150_000)).toBe('One Lakh Fifty Thousand Rupees Only')
    expect(amountInWords(2_512_345)).toBe(
      'Twenty Five Lakh Twelve Thousand Three Hundred Forty Five Rupees Only'
    )
  })

  it('uses crore above 10^7', () => {
    expect(amountInWords(10_000_000)).toBe('One Crore Rupees Only')
    expect(amountInWords(123_456_789)).toBe(
      'Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine Rupees Only'
    )
  })

  it('spells the paisa instead of rounding them away', () => {
    expect(amountInWords(1_250.5)).toBe('One Thousand Two Hundred Fifty Rupees and Fifty Paisa Only')
    expect(amountInWords(99.6)).toBe('Ninety Nine Rupees and Sixty Paisa Only')
    expect(amountInWords(100.3)).toBe('One Hundred Rupees and Thirty Paisa Only')
    expect(amountInWords(4_100.07)).toBe('Four Thousand One Hundred Rupees and Seven Paisa Only')
  })

  it('an amount under one rupee is paisa only', () => {
    expect(amountInWords(0.4)).toBe('Forty Paisa Only')
    expect(amountInWords(0.01)).toBe('One Paisa Only')
  })

  it('rounds to the nearest paisa, without float error', () => {
    expect(amountInWords(1.005)).toBe('One Rupee and One Paisa Only')
    expect(amountInWords(0.1 + 0.2)).toBe('Thirty Paisa Only')
    expect(amountInWords(99.999)).toBe('One Hundred Rupees Only')
  })

  it('a whole crore with no paisa', () => {
    expect(amountInWords(1_00_00_000)).toBe('One Crore Rupees Only')
  })

  it('guards non-finite input, and keeps the sign of a negative', () => {
    expect(amountInWords(Number.NaN)).toBe('')
    expect(amountInWords(Number.POSITIVE_INFINITY)).toBe('')
    expect(amountInWords(-500)).toBe('Minus Five Hundred Rupees Only')
    expect(amountInWords(-0.001)).toBe('Zero Rupees Only')
  })
})

describe('amountInWords (Nepali)', () => {
  it('spells the plan cases: 0.40, 1,250.50 and 1,00,00,000', () => {
    expect(amountInWords(0.4, 'ne')).toBe('चालीस पैसा मात्र')
    expect(amountInWords(1_250.5, 'ne')).toBe('एक हजार दुई सय पचास रुपैयाँ पचास पैसा मात्र')
    expect(amountInWords(1_00_00_000, 'ne')).toBe('एक करोड रुपैयाँ मात्र')
  })

  it('uses its own word for every number below one hundred, and lakh/crore', () => {
    expect(amountInWords(0, 'ne')).toBe('शून्य रुपैयाँ मात्र')
    expect(amountInWords(99, 'ne')).toBe('उनान्सय रुपैयाँ मात्र')
    expect(amountInWords(45, 'ne')).toBe('पैँतालीस रुपैयाँ मात्र')
    expect(amountInWords(2_512_345, 'ne')).toBe('पच्चीस लाख बाह्र हजार तीन सय पैँतालीस रुपैयाँ मात्र')
    expect(amountInWords(-15, 'ne')).toBe('माइनस पन्ध्र रुपैयाँ मात्र')
  })
})
