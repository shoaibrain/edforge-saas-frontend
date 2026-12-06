// Renders one PNG board per screen (phone, tablet and desktop side by side)
// and measures, in each frame, the visible title and where the first data row
// starts. Usage: node shoot.mjs P-8-year-planner [scale]
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const dir = join(HERE, '..', process.argv[2])
const scale = Number(process.argv[3] || 1)
const html = readFileSync(join(dir, 'index.html'), 'utf8')
const meta = JSON.parse(html.match(/const META=(\[.*?\]);/s)[1])
mkdirSync(join(dir, 'boards'), { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 2700, height: 1400 }, deviceScaleFactor: scale })
await page.emulateMedia({ reducedMotion: 'reduce' }) // search hints show their first line, static
const url = pathToFileURL(join(dir, 'index.html')).href
const report = []
for (const m of meta) {
  await page.goto(`${url}?board#${m.id}`)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  const fold = await page.evaluate(() =>
    [...document.querySelectorAll('.vw-f:not(.vw-t)')].map((f) => {
      const fr = f.querySelector('.fr')
      const top = fr.getBoundingClientRect().top
      const h1 = fr.querySelector('h1')
      const row = fr.querySelector('[data-row]')
      const dev = fr.dataset.dev || (fr.classList.contains('ph') ? 'ph' : fr.classList.contains('tb') ? 'tb' : 'dt')
      const H = fr.getBoundingClientRect().height
      const r = row ? Math.round(row.getBoundingClientRect().top - top) : null
      const t = h1 ? Math.round(h1.getBoundingClientRect().top - top) : null
      return { dev, h: H, title: t, titleVisible: t !== null && t >= 0 && t < H, firstRow: r, aboveFold: r !== null && r < H - 40 }
    }),
  )
  report.push({ id: m.id, title: m.title, fold })
  const el = await page.$('.vw-main')
  await el.screenshot({ path: join(dir, 'boards', `${m.id}.png`) })
  console.log(m.id, fold.map((f) => `${f.dev}: h1 ${f.title} row ${f.firstRow}${f.aboveFold ? '' : ' BELOW'}`).join(' | '))
}
writeFileSync(join(dir, 'fold.json'), JSON.stringify(report, null, 1))
await browser.close()
