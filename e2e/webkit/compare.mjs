/** Writes e2e/webkit/out/report.md: only what WebKit does that Chromium does not, per page, size and theme. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = join(process.cwd(), 'e2e/webkit/out')
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const lines = []
let visits = 0
for (const dir of readdirSync(OUT).filter((d) => d.endsWith('-webkit'))) {
  const size = dir.replace(/-webkit$/, '')
  for (const file of readdirSync(join(OUT, dir)).filter((f) => f.endsWith('.json'))) {
    const w = read(join(OUT, dir, file))
    const other = join(OUT, `${size}-chromium`, file)
    if (!existsSync(other)) continue
    const c = read(other)
    visits++
    const found = []
    if (w.failed && !c.failed) found.push(`did not load: ${w.failed}`)
    if (w.at !== c.at) found.push(`lands on ${w.at}, Chromium on ${c.at}`)
    if ((w.sideways ?? 0) > 1 && (c.sideways ?? 0) <= 1) found.push(`scrolls sideways by ${w.sideways}px`)
    // The engines word the same failure differently, and only WebKit warns about one viewport key.
    const kind = (x) => x.replace(/^(console: |pageerror: )?(TypeError).*/, '$2')
    const noise = (x) => /Viewport argument key|\[React Query\]|^Navigated to |sr-only/.test(x)
    for (const key of ['errors', 'offRight', 'clipped', 'collapsed']) {
      const theirs = new Set((c[key] ?? []).map(kind))
      const extra = (w[key] ?? []).filter((x) => !noise(x) && !theirs.has(kind(x)))
      if (extra.length) found.push(`${key}: ${extra.slice(0, 5).join(' | ')}`)
    }
    // Two controls can share a name (both month arrows), so pair them in document order.
    const numbered = (list) => { const seen = {}; return (list ?? []).map((b) => ({ ...b, what: `${b.what} #${(seen[b.what] = (seen[b.what] ?? 0) + 1)}` })) }
    const boxes = new Map(numbered(c.boxes).map((b) => [b.what, b]))
    const moved = numbered(w.boxes).filter((b) => {
      const o = boxes.get(b.what)
      return o && Math.max(Math.abs(b.w - o.w), Math.abs(b.h - o.h), Math.abs(b.x - o.x), Math.abs(b.y - o.y)) > 12
    })
    if (moved.length) found.push(`sized or placed differently: ${moved.slice(0, 5).map((b) => { const o = boxes.get(b.what); return `${b.what} ${b.w}x${b.h} at ${b.x},${b.y} (Chromium ${o.w}x${o.h} at ${o.x},${o.y})` }).join(' | ')}`)
    if (found.length) lines.push(`## ${size} ${w.role} ${w.theme} ${w.path}\nScreens: ${dir}/${file.replace('.json', '.png')} and ${size}-chromium/${file.replace('.json', '.png')}\n${found.map((f) => `- ${f}`).join('\n')}`)
  }
}
writeFileSync(join(OUT, 'report.md'), `# WebKit against Chromium, student and parent pages\n\n${visits} visits compared, ${lines.length} with differences.\n\n${lines.join('\n\n')}\n`)
console.log(`${visits} visits compared, ${lines.length} with differences`)
// The run log is what a sandbox can read back; the artifact host is often blocked. Our own app on mocked data only.
console.log(lines.join('\n\n'))
const list = join(process.cwd(), 'e2e/webkit/shots.txt')
for (const name of existsSync(list) ? readFileSync(list, 'utf8').split('\n').filter(Boolean) : []) {
  const file = join(OUT, name)
  if (existsSync(file)) console.log(`SHOT ${name} ${readFileSync(file).toString('base64')}`)
}
