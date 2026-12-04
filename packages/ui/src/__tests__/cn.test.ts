import { describe, expect, it } from 'vitest'
import { cn } from '../utils'

describe('cn', () => {
  it('keeps a phone font size beside a text colour', () => {
    expect(cn('text-phone-body', 'text-[rgb(var(--tint))]')).toBe('text-phone-body text-[rgb(var(--tint))]')
  })

  it('lets a later font size win over an earlier one', () => {
    expect(cn('text-sm', 'phone:text-phone-subhead', 'text-phone-footnote')).toBe('phone:text-phone-subhead text-phone-footnote')
  })
})
