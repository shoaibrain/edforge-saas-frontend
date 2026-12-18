import { describe, expect, it } from 'vitest'
import * as wcag from 'wcag-contrast'
import { resolveThemes, rgbOf } from '../../../../theme/src/token-themes.mjs'
import { GUIDED_ACCENT, type GuidedAccent } from '../guided-form/accent'

// Every colour pair the guided-form primitives draw text or icons with, in both
// themes. Text needs 4.5:1; icons and other non-text marks need 3:1.

type Rgb = [number, number, number]

function tokens(vars: Record<string, string>): Record<string, Rgb> {
  const out: Record<string, Rgb> = {}
  for (const name of Object.keys(vars)) {
    try {
      out[name] = rgbOf(vars, name) as Rgb
    } catch {
      // not a colour token
    }
  }
  return out
}

const resolved = resolveThemes() as Record<string, Record<string, string>>
const themes = Object.fromEntries(Object.entries(resolved).map(([name, vars]) => [name, tokens(vars)]))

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
      ['pending icon', t['text-secondary'], t['background-tertiary']],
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
