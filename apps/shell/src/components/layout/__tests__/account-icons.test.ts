/**
 * The account's arrows at the sizes design 2 draws (kit shell.css): a row's
 * chevron and the menu's Back are the small icon, 18px; the sheet's round Back
 * is the full icon, 20px. jsdom loads no stylesheet, so this reads the rules.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../account.css'), 'utf8')
const sizeOf = (selector: string) => {
  const rule = css.split('}').find((r) => r.split('{')[0]!.trim() === selector)
  return [rule?.match(/width: (\d+)px/)?.[1], rule?.match(/height: (\d+)px/)?.[1]].map(Number)
}

describe("the account's arrows", () => {
  it.each([['.am-go', 18], ['.am-back svg', 18], ['.am-back.sh svg', 20]])('%s is %ipx', (selector, size) => {
    expect(sizeOf(selector)).toEqual([size, size])
  })
})
