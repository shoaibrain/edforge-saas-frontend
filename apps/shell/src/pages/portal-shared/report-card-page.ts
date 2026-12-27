/**
 * The report card drawn as a page, for the paper preview: the school sends no
 * file for it, so the page is drawn from what the card read says, nothing more.
 */
export interface ReportCardPage {
  school?: string
  term: string
  student?: string
  grade?: string
  rows: ReadonlyArray<readonly [subject: string, grade: string]>
}

const xml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function reportCardPage({ school, term, student, grade, rows }: ReportCardPage) {
  const say = (x: number, y: number, size: number, text: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${xml(text)}</text>`
  const head = [school ? say(48, 62, 29, school, 'fill="#fff" font-weight="700"') : '', say(48, school ? 96 : 78, 18, term, 'fill="#fff"')]
  const body = [student ? say(48, 200, 38, student, 'font-weight="700"') : '', grade ? say(48, 234, 18, grade) : '']
  const lines = rows.map(([subject, mark], i) => {
    const y = 300 + i * 56
    return `${say(48, y, 20, subject)}${say(768, y, 20, mark, 'text-anchor="end" font-weight="700"')}<path d="M48 ${y + 20}H768" stroke="#ddd8cf"/>`
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="816" height="1056" viewBox="0 0 816 1056" font-family="Inter, system-ui, sans-serif" fill="#24211d"><rect width="816" height="1056" fill="#fff"/><rect width="816" height="130" fill="#1d3a6e"/>${head.join('')}${body.join('')}${lines.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
