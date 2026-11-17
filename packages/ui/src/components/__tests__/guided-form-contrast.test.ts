import { describe, expect, it } from 'vitest'
import * as wcag from 'wcag-contrast'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GUIDED_ACCENT, type GuidedAccent } from '../guided-form/accent'

// Every colour pair the guided-form primitives draw text or icons with, in both
// themes. Text needs 4.5:1; icons and other non-text marks need 3:1.

type Rgb = [number, number, number]

const css = readFileSync(resolve(process.cwd(), 'packages/theme/src/base.css'), 'utf8')

function tokens(selector: ':root' | '.dark'): Record<string, Rgb> {
  const block = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([\\s\\S]*?)\\n\\}`, 'm'))?.[1] ?? ''
  const raw: Record<string, string> = {}
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) raw[m[1]] = m[2].trim()
  const out: Record<string, Rgb> = {}
  const resolveVar = (name: string, depth = 0): Rgb | undefined => {
    const value = raw[name]
    if (!value || depth > 5) return undefined
    const rgb = value.match(/^(\d+)\s+(\d+)\s+(\d+)$/)
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
    const alias = value.match(/^var\(--([a-z0-9-]+)\)$/)
    return alias ? resolveVar(alias[1], depth + 1) : undefined
  }
  for (const name of Object.keys(raw)) {
    const v = resolveVar(name)
    if (v) out[name] = v
  }
  return out
}

const light = tokens(':root')
const themes = { light, dark: { ...light, ...tokens('.dark') } }

function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((c, i) => Math.round(c * alpha + bottom[i] * (1 - alpha))) as Rgb
}

const accents = Object.keys(GUIDED_ACCENT) as GuidedAccent[]

/** The token a chosen chip's border actually uses, read from the accent classes. */
function chosenBorderToken(accent: GuidedAccent): string {
  const token = GUIDED_ACCENT[accent].selected.match(/border-\[rgb\(var\(--([a-z-]+)\)\)\]/)?.[1]
  if (!token) throw new Error(`no border token for ${accent}`)
  return token
}

describe('guided-form contrast', () => {
  for (const [theme, t] of Object.entries(themes)) {
    const card = t['background-secondary']
    const textPairs: Array<[string, Rgb, Rgb]> = [
      ['title on card', t['text-primary'], card],
      ['description and off chip on card', t['text-secondary'], card],
      ['hint, eyebrow and optional label on card', t['text-tertiary'], card],
      ['error check row on card', t['state-danger-fg'], card],
      ['error summary', t['state-danger-fg'], t['state-danger-bg']],
      ['warning chip', t['state-warning-fg'], t['state-warning-bg']],
      ['footnote on the actions block', t['text-tertiary'], over(t['background-tertiary'], 0.5, card)],
      ...accents.map((a): [string, Rgb, Rgb] => [`${a} ink on its soft fill`, t[`crayon-${a}-ink`], t[`crayon-${a}-soft`]]),
      // WeekGrid: busy cells stripe the state fill with the card, so text must read on both.
      ['week grid teacher busy on its stripe', t['state-danger-fg'], t['state-danger-bg']],
      ['week grid room busy on the card stripe', t['state-warning-fg'], card],
      ...accents.map((a): [string, Rgb, Rgb] => [`week grid "was here" in ${a} ink on card`, t[`crayon-${a}-ink`], card]),
      ['locked value on its tertiary fill', t['text-primary'], t['background-tertiary']],
    ]
    const iconPairs: Array<[string, Rgb, Rgb]> = [
      ['passed icon', t['state-success-fg'], t['state-success-bg']],
      ['warning icon', t['state-warning-fg'], t['state-warning-bg']],
      ['error icon', t['state-danger-fg'], t['state-danger-bg']],
      ['pending icon', t['text-tertiary'], t['background-tertiary']],
      ['done badge', t['state-success-fg'], t['state-success-bg']],
      ['focus ring on card', t['border-focus'], card],
      ...accents.map((a): [string, Rgb, Rgb] => [`${a} chosen border on card`, t[chosenBorderToken(a)], card]),
      ['week grid clash border on card', t['state-danger-border'], card],
      ['locked value lock icon', t['text-tertiary'], t['background-tertiary']],
    ]

    it(`${theme}: text pairs reach 4.5:1`, () => {
      const failing = textPairs
        .map(([name, fg, bg]) => ({ name, ratio: wcag.rgb(fg, bg) }))
        .filter((p) => p.ratio < 4.5)
        .map((p) => `${p.name} ${p.ratio.toFixed(2)}`)
      expect(failing).toEqual([])
    })

    it(`${theme}: icons and marks reach 3:1`, () => {
      const failing = iconPairs
        .map(([name, fg, bg]) => ({ name, ratio: wcag.rgb(fg, bg) }))
        .filter((p) => p.ratio < 3)
        .map((p) => `${p.name} ${p.ratio.toFixed(2)}`)
      expect(failing).toEqual([])
    })
  }
})
