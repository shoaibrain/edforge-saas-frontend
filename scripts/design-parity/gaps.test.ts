// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { MAP, gapsOn, type Gap } from './common'

const all: Gap = { design: '.a', react: '.a', reason: '#1' }
const computer: Gap = { design: '.b', react: '.b', reason: '#2', devices: ['desktop'] }

describe('gap masks by device', () => {
  it('takes a mask with no devices everywhere, and one with devices only there', () => {
    expect(gapsOn([all, computer], 'desktop')).toEqual([all, computer])
    expect(gapsOn([all, computer], 'phone')).toEqual([all])
    expect(gapsOn(undefined, 'phone')).toBeUndefined()
  })

  it('masks the spreadsheet button on Fee setup on a computer only, where it is drawn', () => {
    const masks = (d: 'phone' | 'ipad' | 'desktop') => gapsOn(MAP.screens['finance-setup-fees'].gaps as Gap[], d)!.map((g) => g.design)
    const button = 'button:has-text("Bring in from a spreadsheet")'
    expect(masks('desktop')).toContain(button)
    expect(masks('phone')).not.toContain(button)
    expect(masks('ipad')).not.toContain(button)
  })
})
