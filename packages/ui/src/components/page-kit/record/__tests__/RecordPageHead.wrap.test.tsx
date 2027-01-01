import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RecordPageHead } from '../RecordPageHead'

describe('RecordPageHead contact tiles at large text', () => {
  it('wraps to another row rather than run off both sides of a narrow phone', () => {
    render(<RecordPageHead name="Claire Greene" contactLabel="Contact Claire Greene" contact={[{ label: 'Call', icon: null, href: 'tel:1' }, { label: 'Message', icon: null }, { label: 'Email', icon: null, href: 'mailto:a@b.test' }]} />)
    for (const group of screen.getAllByRole('group', { name: 'Contact Claire Greene' })) expect(group.className).toContain('flex-wrap')
  })
})
