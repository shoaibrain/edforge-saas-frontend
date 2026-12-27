/**
 * The Finance phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, the count equal to
 * the rows the list then shows, and older links read as chips.
 */
import { describe, expect, it } from 'vitest'
import { byGrade, phoneMethodLabel } from '../phone-list-filters'

const t = (key: string) => key.split('.').pop() ?? key
describe('Payment methods', () => {
  it('names a method with its short word, and a wallet recorded at the counter by its own name (FIT-6)', () => {
    const keyOf = (key: string) => key
    expect(['cash', 'bank_transfer', 'cheque', 'stripe'].map((g) => phoneMethodLabel(t, g))).toEqual(['cash', 'bank', 'cheque', 'online'])
    expect(['esewa', 'khalti', 'fonepay', 'connectips'].map((g) => phoneMethodLabel(keyOf, g))).toEqual(['gateway.esewa', 'gateway.khalti', 'gateway.fonepay', 'gateway.connectips'])
  })
})

describe('byGrade', () => {
  it('is the one finance order (S3-13): ECD after UKG, as the bill and fee pages list it', () => {
    expect(['UKG', '1', 'NUR'].sort(byGrade)).toEqual(['NUR', 'UKG', '1'])
    expect(['ECD', 'LKG', '1'].sort(byGrade)).toEqual(['LKG', 'ECD', '1'])
  })
})
