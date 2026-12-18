import { useState } from 'react'
import { Field, IdCard, Input, SchoolPaperPreview, type SchoolPaperBrand } from '@edforge/ui'

/**
 * Development fixture for the SchoolPaper kit: design-language
 * components/SchoolPaper/preview.html, plus the SP-6 live preview beside a
 * form. Fictional schools; their logos and the grey photo stand-ins are the
 * review's own drawings (A-1), not app assets.
 */

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`)}`
const letters = (text: string, size: number, fill: string, y = 58) =>
  `<text x="50" y="${y}" text-anchor="middle" font-family="Anek Latin, Anek Devanagari, Inter, sans-serif" font-weight="650" font-size="${size}" fill="${fill}">${text}</text>`

const shieldLogo = (color: string, text: string) =>
  svg(
    `<path d="M50 4 L90 16 V48 C90 74 72 90 50 97 C28 90 10 74 10 48 V16 Z" fill="${color}"/>` +
      `<path d="M50 12 L83 22 V48 C83 69 68 82 50 89 C32 82 17 69 17 48 V22 Z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>` +
      letters(text, 30, '#fff', 56),
  )
const sealLogo = (color: string, text: string) =>
  svg(
    `<circle cx="50" cy="50" r="46" fill="#fff" stroke="${color}" stroke-width="6"/>` +
      `<circle cx="50" cy="50" r="36" fill="none" stroke="${color}" stroke-width="1.5"/>` +
      letters(text, 46, color),
  )

function hashOf(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const SKIN = ['#a9b0b3', '#9da5a8', '#b3b9bb', '#959da0', '#a3abae']
const HAIR = ['#5d6568', '#535b5e', '#676f72', '#4b5255']
const WALL = ['#e3e6e7', '#dfe3e4', '#e6e8e8']
const ID = ['#dfe5ea', '#e2e7eb']
const UNIFORM = ['#7f888c', '#868f93', '#798286']
const CLOTHES = ['#8a9396', '#7d8689', '#939b9e', '#858d90']
function face(name: string, kind: 'student' | 'staff', hair: 'short' | 'long') {
  const h = hashOf(name + kind)
  const p = (a: string[], k: number) => a[(h >>> k) % a.length]
  const skin = p(SKIN, 0)
  const hc = p(HAIR, 3)
  const wall = kind === 'student' ? p(ID, 6) : p(WALL, 6)
  const cloth = kind === 'student' ? p(UNIFORM, 9) : p(CLOTHES, 9)
  const tilt = ((h >>> 15) % 7) - 3
  const hx = 50 + ((h >>> 18) % 7) - 3
  const back =
    hair === 'long'
      ? `<path d="M${hx - 21} 40 Q${hx - 24} 78 ${hx - 14} 92 L${hx + 14} 92 Q${hx + 24} 78 ${hx + 21} 40 Z" fill="${hc}"/>`
      : ''
  return svg(
    `<rect width="100" height="100" fill="${wall}"/><g transform="rotate(${tilt} 50 60) translate(50 46) scale(1.42) translate(-50 -46)">${back}` +
      `<path d="M8 104 Q12 74 ${hx - 6} 70 L${hx + 6} 70 Q88 74 92 104 Z" fill="${cloth}"/>` +
      `<rect x="${hx - 7}" y="56" width="14" height="16" rx="6" fill="${skin}"/>` +
      `<ellipse cx="${hx}" cy="44" rx="16" ry="19.5" fill="${skin}"/>` +
      `<path d="M${hx - 17} 44 Q${hx - 18} 22 ${hx} 22 Q${hx + 18} 22 ${hx + 17} 44 Q${hx + 12} 31 ${hx} 31 Q${hx - 12} 31 ${hx - 17} 44 Z" fill="${hc}"/></g>`,
  )
}

const SCOGGINS: SchoolPaperBrand = {
  name: { en: 'Scoggins Middle School', ne: 'स्कगिन्स माध्यमिक विद्यालय' },
  motto: { en: 'Learning with purpose', ne: 'उद्देश्यसहितको सिकाइ' },
  address: { en: 'Lazimpat, Kathmandu · 01-4412345', ne: 'लाजिम्पाट, काठमाडौं · ०१-४४१२३४५' },
  color: '#1d3a6e',
  logoUrl: shieldLogo('#1d3a6e', 'SMS'),
  template: 'band',
}
const JANATA: SchoolPaperBrand = {
  name: { en: 'Janata Secondary School', ne: 'जनता माध्यमिक विद्यालय' },
  motto: { en: 'Education for all', ne: 'सबैका लागि शिक्षा' },
  address: { en: 'Bharatpur-10, Chitwan · 056-520411', ne: 'भरतपुर-१०, चितवन · ०५६-५२०४११' },
  color: '#1f6b45',
  logoUrl: sealLogo('#1f6b45', 'ज'),
  template: 'band',
}
const HILLSIDE: SchoolPaperBrand = {
  name: { en: 'Hillside Boarding School', ne: 'हिलसाइड बोर्डिङ स्कुल' },
  motto: { en: 'Stand tall, serve well', ne: 'उभिऊ, सेवा गर' },
  address: { en: 'Pokhara-17, Kaski · 061-430210', ne: 'पोखरा-१७, कास्की · ०६१-४३०२१०' },
  color: '#7a2331',
  accent: '#c9a227',
  template: 'tall',
}
const SUNFLOWER: SchoolPaperBrand = {
  name: { en: 'Sunflower Montessori', ne: 'सनफ्लावर मन्टेसरी' },
  motto: { en: 'Little steps, every day', ne: 'हरेक दिन सानो पाइला' },
  address: { en: 'Butwal-11, Rupandehi', ne: 'बुटवल-११, रुपन्देही' },
  color: '#f2c84b',
  monogram: 'S',
}

const anish = {
  kind: 'student' as const,
  name: 'Anish Thapa',
  nameAlt: 'अनिश थापा',
  photoUrl: face('Anish Thapa', 'student', 'short'),
  fields: [
    { label: 'Class', value: 'Grade 7 B' },
    { label: 'Student ID', value: '2083-0439' },
    { label: 'Guardian', value: '9841-220913' },
  ],
  validity: 'Valid to Chaitra 2083',
}

function Label({ children }: { children: string }) {
  return <p className="m-0 mb-2 text-phone-footnote font-semibold text-text-secondary">{children}</p>
}

function LivePreview() {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState('')
  return (
    <div className="flex flex-wrap items-start gap-6">
      <form className="flex w-72 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <Field label="Name" controlId="dev-paper-name">
          <Input id="dev-paper-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Class" controlId="dev-paper-class">
          <Input id="dev-paper-class" value={grade} onChange={(e) => setGrade(e.target.value)} />
        </Field>
      </form>
      <SchoolPaperPreview note="In Sunflower's own colours, as set in Settings. Printed from the record once there is a photo.">
        <IdCard
          brand={SUNFLOWER}
          kind="student"
          name={name}
          fields={[
            { label: 'Class', value: grade },
            { label: 'Student ID', value: 'On admit' },
          ]}
          validity="Valid to Chaitra 2083"
          side="front"
          canEditBrand
        />
      </SchoolPaperPreview>
    </div>
  )
}

export default function SchoolPaperDevPage() {
  return (
    <div className="m-5 flex flex-col gap-6" data-testid="dev-paper">
      <div>
        <Label>Same student, three schools: each card speaks its own school</Label>
        <div className="flex flex-wrap items-start gap-6">
          <IdCard brand={SCOGGINS} side="front" lang="en" {...anish} />
          <IdCard brand={JANATA} side="front" lang="en" {...anish} />
          <IdCard brand={HILLSIDE} side="front" lang="en" {...anish} />
        </div>
      </div>
      <div>
        <Label>Front and back, a staff card, in Nepali</Label>
        <IdCard
          brand={JANATA}
          lang="ne"
          kind="staff"
          name="सीता गुरुङ"
          nameAlt="Sita Gurung"
          photoUrl={face('Sita Gurung', 'staff', 'long')}
          fields={[
            { label: 'पद', value: 'कक्षा शिक्षक' },
            { label: 'विभाग', value: 'विज्ञान' },
            { label: 'कर्मचारी नं.', value: 'JSS-0127' },
          ]}
          back={[
            { label: 'रक्त समूह', value: 'B+' },
            { label: 'आपतकालीन', value: '९८५१-०४४७२१' },
            { label: 'ठेगाना', value: 'भरतपुर-४, चितवन' },
          ]}
          validity="२०८४ असार सम्म"
        />
      </div>
      <div>
        <Label>Any colour the school picks stays legible: a pale yellow brand gets dark words</Label>
        <IdCard
          brand={SUNFLOWER}
          side="front"
          lang="en"
          kind="student"
          name="Pema Lama"
          nameAlt="पेमा लामा"
          photoUrl={face('Pema Lama', 'student', 'long')}
          fields={[
            { label: 'Class', value: 'UKG' },
            { label: 'Student ID', value: '2083-0012' },
          ]}
          validity="Valid to Chaitra 2083"
        />
      </div>
      <div>
        <Label>Builds as you type, no photo yet, seen by an admin</Label>
        <LivePreview />
      </div>
    </div>
  )
}
