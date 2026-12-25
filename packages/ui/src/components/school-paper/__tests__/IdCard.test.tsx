import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { axeViolations } from '../../../__tests__/axe'
import { IdCard, type IdCardProps } from '../IdCard'
import { SchoolPaperPreview } from '../SchoolPaperPreview'
import type { SchoolPaperBrand } from '../brand'

const scoggins: SchoolPaperBrand = {
  name: { en: 'Scoggins Middle School', ne: 'स्कगिन्स माध्यमिक विद्यालय' },
  motto: { en: 'Learning with purpose', ne: 'उद्देश्यसहितको सिकाइ' },
  address: { en: 'Lazimpat, Kathmandu · 01-4412345', ne: 'लाजिम्पाट, काठमाडौं · ०१-४४१२३४५' },
  color: '#1d3a6e',
}

const base: IdCardProps = {
  brand: scoggins,
  kind: 'student',
  name: 'Anish Thapa',
  nameAlt: 'अनिश थापा',
  fields: [
    { label: 'Class', value: 'Grade 7 B' },
    { label: 'Student ID', value: '2083-0439' },
  ],
  back: [{ label: 'Blood group', value: 'B+' }],
  validity: 'Valid to Chaitra 2083',
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

describe('IdCard', () => {
  it('names the front and the back for screen readers', () => {
    render(<IdCard {...base} />)
    expect(screen.getByRole('group', { name: 'Student identity card, Anish Thapa' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Student identity card, back' })).toBeInTheDocument()
  })

  it('reads as text: school, name, photo and every field, not one picture', () => {
    render(<IdCard {...base} side="front" photoUrl="/photos/anish.jpg" />)
    const front = screen.getByRole('group', { name: 'Student identity card, Anish Thapa' })
    expect(screen.queryByRole('img', { name: /identity card/ })).toBeNull()
    expect(front).toHaveTextContent('Scoggins Middle School')
    expect(front).toHaveTextContent('Learning with purpose')
    expect(screen.getByText('Anish Thapa')).toBeInTheDocument()
    expect(screen.getByText('अनिश थापा')).toHaveAttribute('lang', 'ne')
    expect(screen.getByRole('img', { name: 'Photo of Anish Thapa' })).toBeInTheDocument()
    const terms = screen.getAllByRole('term').map((el) => el.textContent)
    const values = screen.getAllByRole('definition').map((el) => el.textContent)
    expect(terms).toEqual(['Class', 'Student ID'])
    expect(values).toEqual(['Grade 7 B', '2083-0439'])
    expect(front).toHaveTextContent('Valid to Chaitra 2083')
  })

  it('reads the back as text too', () => {
    render(<IdCard {...base} side="back" />)
    const back = screen.getByRole('group', { name: 'Student identity card, back' })
    expect(screen.getByRole('term')).toHaveTextContent('Blood group')
    expect(screen.getByRole('definition')).toHaveTextContent('B+')
    expect(back).toHaveTextContent('If found, please return to')
    expect(back).toHaveTextContent('Lazimpat, Kathmandu')
    expect(back).toHaveTextContent('Principal')
  })

  it('draws one side when asked', () => {
    const { container, rerender } = render(<IdCard {...base} side="front" />)
    expect(screen.queryByRole('group', { name: /back$/ })).toBeNull()
    rerender(<IdCard {...base} side="back" />)
    expect(screen.queryByRole('group', { name: /Anish Thapa$/ })).toBeNull()
    expect(container.querySelector('.sp-ret')).toHaveTextContent('If found, please return to')
  })

  it('takes its width and leaves the height to the ID-1 ratio of its template', () => {
    const { container, rerender } = render(<IdCard {...base} side="front" width={360} />)
    const card = () => container.querySelector<HTMLElement>('.sp-card')!
    expect(card().style.width).toBe('360px')
    expect(card().style.height).toBe('')
    expect(card().classList.contains('sp-band')).toBe(true)
    rerender(<IdCard {...base} side="front" template="tall" width={244} />)
    expect(card().style.height).toBe('')
    expect(card().classList.contains('sp-tall')).toBe(true)
  })

  it('wears the school colour, darkened for words on paper, and marks its surfaces for the glass', () => {
    const { container } = render(<IdCard {...base} brand={{ ...scoggins, color: '#f2c84b' }} side="front" />)
    const card = container.querySelector<HTMLElement>('.sp-card')!
    expect(card.dataset.surface).toBe('light')
    expect(card.style.getPropertyValue('--sp-brand')).toBe('#f2c84b')
    expect(card.style.getPropertyValue('--sp-ink')).not.toBe('#f2c84b')
    expect(card.style.getPropertyValue('--sp-on')).toBe('#1a1814')
    expect(container.querySelector<HTMLElement>('.sp-head')!.dataset.surface).toBe('light')
  })

  it('shows the real photo, or an empty photo box, never initials', () => {
    const { container, rerender } = render(<IdCard {...base} side="front" photoUrl="/photos/anish.jpg" />)
    expect(container.querySelector('img.sp-photo')?.getAttribute('src')).toBe('/photos/anish.jpg')
    rerender(<IdCard {...base} side="front" photoUrl={null} />)
    expect(container.querySelector('img.sp-photo')).toBeNull()
    expect(screen.getByTestId('sp-photo-box')).toHaveTextContent('Photo')
    expect(screen.getByRole('img', { name: 'No photo yet' })).toBe(screen.getByTestId('sp-photo-box'))
  })

  it('draws the school logo when it has one, else a monogram in its colour', () => {
    const { container, rerender } = render(<IdCard {...base} side="front" brand={{ ...scoggins, logoUrl: '/logo.png' }} />)
    expect(container.querySelector('img.sp-logo')?.getAttribute('alt')).toBe('Scoggins Middle School logo')
    rerender(<IdCard {...base} side="front" />)
    expect(container.querySelector('svg.sp-crest text')?.textContent).toBe('SMS')
    expect(container.querySelector('svg.sp-crest rect')?.getAttribute('fill')).toBe('#1d3a6e')
  })

  it('tells only an admin, in one line, to add the logo', () => {
    const { rerender } = render(<IdCard {...base} side="front" />)
    expect(screen.queryByText('Add your logo in Settings')).toBeNull()
    rerender(<IdCard {...base} side="front" canEditBrand />)
    expect(screen.getByText('Add your logo in Settings')).toBeInTheDocument()
    rerender(<IdCard {...base} side="front" canEditBrand brand={{ ...scoggins, logoUrl: '/logo.png' }} />)
    expect(screen.queryByText('Add your logo in Settings')).toBeNull()
  })

  it('speaks the paper language, even in an English screen', () => {
    render(<IdCard {...base} kind="staff" lang="ne" name="सीता गुरुङ" />)
    expect(screen.getByRole('group', { name: 'कर्मचारी परिचयपत्र, सीता गुरुङ' })).toBeInTheDocument()
    expect(screen.getByText('स्कगिन्स माध्यमिक विद्यालय', { selector: '.sp-sch b' })).toBeInTheDocument()
    expect(screen.getByText('प्रधानाध्यापक')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'कर्मचारी परिचयपत्र, सीता गुरुङ' })).toHaveAttribute('lang', 'ne')
  })

  it('follows the reader language when no paper language is given', async () => {
    await i18n.changeLanguage('ne')
    render(<IdCard {...base} side="front" />)
    expect(screen.getByRole('group', { name: 'विद्यार्थी परिचयपत्र, Anish Thapa' })).toBeInTheDocument()
  })

  it('builds as a form is typed: an empty name and empty values hold their places (SP-6)', () => {
    const { container } = render(
      <SchoolPaperPreview>
        <IdCard {...base} side="front" name="" fields={[{ label: 'Class', value: '' }]} />
      </SchoolPaperPreview>,
    )
    expect(screen.getByRole('heading', { name: 'What this creates' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Student identity card, Name' })).toBeInTheDocument()
    expect(container.querySelector('.sp-name')).toHaveAttribute('data-empty')
    expect(container.querySelector('.sp-f dd')).toHaveTextContent('—')
  })

  it('sets the print zoom so the card prints at 85.6 × 54 mm', () => {
    const { container } = render(<IdCard {...base} side="front" width={360} />)
    const zoom = Number(container.querySelector<HTMLElement>('.sp-card')!.style.getPropertyValue('--sp-print-zoom'))
    expect(zoom * 360).toBeCloseTo((85.6 / 25.4) * 96, 0)
  })

  it('has no axe violations', async () => {
    const { container } = render(<IdCard {...base} canEditBrand />)
    expect(await axeViolations(container)).toEqual([])
  })
})

describe('school paper strings', () => {
  it('exist in English and Nepali', () => {
    const en = (I18N_RESOURCES as Record<string, Record<string, Record<string, unknown>>>).en.common.schoolPaper
    const ne = (I18N_RESOURCES as Record<string, Record<string, Record<string, unknown>>>).ne.common.schoolPaper
    expect(Object.keys(ne as object).sort()).toEqual(Object.keys(en as object).sort())
  })
})
