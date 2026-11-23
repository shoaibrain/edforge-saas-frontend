import { describe, expect, it } from 'vitest'
import { csvCell } from '../csv'

describe('csvCell', () => {
  it.each([
    ['=HYPERLINK("http://x","y")', `"'=HYPERLINK(""http://x"",""y"")"`],
    ['=1+2', "'=1+2"],
    ['+cmd', "'+cmd"],
    ['-2+3', "'-2+3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\tlead', "'\tlead"],
    ['\rlead', `"'\rlead"`],
  ])('neutralises a formula start: %j', (input, expected) => {
    expect(csvCell(input)).toBe(expected)
  })

  it.each([
    [-1250, '-1250'],
    [0.5, '0.5'],
    ['-1250', '-1250'],
    ['+977', '+977'],
    ['12.50', '12.50'],
  ])('leaves numbers alone: %j', (input, expected) => {
    expect(csvCell(input)).toBe(expected)
  })

  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Sharma, Asha')).toBe('"Sharma, Asha"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })

  it('writes plain text, booleans and empty values as is', () => {
    expect(csvCell('Asha Sharma')).toBe('Asha Sharma')
    expect(csvCell('a=b')).toBe('a=b')
    expect(csvCell(true)).toBe('true')
    expect(csvCell('')).toBe('')
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
  })
})
