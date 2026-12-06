// Writes <dir>/README.md from the prototype module, its fold.json and the canvas link.
// Usage: node readme.mjs p8
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CANVAS = JSON.parse(readFileSync(join(HERE, 'canvases.json'), 'utf8'))
const plain = (s) => s.replace(/<br\s*\/?>/g, ' ').replace(/<code>(.*?)<\/code>/g, '`$1`').replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

for (const key of process.argv.slice(2)) {
  const P = (await import(`./${key}.mjs`)).default
  const dir = join(HERE, '..', P.dir)
  const fold = JSON.parse(readFileSync(join(dir, 'fold.json'), 'utf8'))
  const f = (id, d) => {
    const x = fold.find((r) => r.id === id)?.fold.find((r) => r.dev === d)
    if (!x) return '–'
    return `${x.titleVisible ? 'title ✓' : 'title ✗'} · row y ${x.firstRow ?? '–'}${x.firstRow !== null && !x.aboveFold ? ' ✗' : ''}`
  }
  const rows = P.screens.map((s) => `| [${s.title}](boards/${s.id}.png) | ${f(s.id, 'ph')} | ${f(s.id, 'tb')} | ${f(s.id, 'dt')} |`).join('\n')
  const why = P.screens.map((s) => `- **${s.title}.** ${plain(s.why || '')}`).join('\n')
  const md = `# ${P.title}

| | |
| --- | --- |
| **Status** | Draft for owner review (round 2: existing desktop list pages kept). Nothing is built from it until the owner approves. |
| **Canvas** | ${CANVAS[key] ? `[${P.title}](${CANVAS[key]}) (private Design canvas; press Play on “Start here”)` : 'to be published'} |
| **Clickable HTML** | [\`index.html\`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [\`boards/\`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

${plain(P.intro)}

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by \`_build/shoot.mjs\`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
${rows}

## What each screen answers

${why}
${P.questions ? `\n## Calls the docs don't cover (asked on #780)\n\n${P.questions.map((q) => `- ${q}`).join('\n')}\n` : ''}
## Rebuild

\`\`\`bash
node docs/design/wave-5/prototypes/_build/build.mjs ${key} && node docs/design/wave-5/prototypes/_build/shoot.mjs ${P.dir} && node docs/design/wave-5/prototypes/_build/readme.mjs ${key}
\`\`\`

All names, schools, amounts and dates are invented sample data.
`
  writeFileSync(join(dir, 'README.md'), md)
  console.log('wrote', join(dir, 'README.md'))
}
