/**
 * axe-core for component tests (a dev dependency; nothing ships). It runs on a
 * rendered subtree in jsdom. Colour contrast is off because jsdom has no
 * layout (the theme's contrast tests cover the tokens), and "region" is off
 * because a component is tested outside a page's landmarks.
 */
import axe from 'axe-core'

export async function axeViolations(root: Element): Promise<string[]> {
  const result = await axe.run(root, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  })
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)
}
