import { afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { RowLink } from '../RowLink'
import { searchHref } from '../row-href'
import { MobileCardRow } from '../../hig/MobileCardRow'

afterEach(() => window.history.replaceState(null, '', '/'))

describe('RowLink', () => {
  it('follows the href itself when no onOpen is given', () => {
    render(<RowLink href="/academics/exams?sel=mid">Mid-term</RowLink>)
    const link = screen.getByRole('link', { name: 'Mid-term' })
    expect(fireEvent.click(link)).toBe(true)
    expect(link.hasAttribute('data-row-link')).toBe(true)
  })
})

describe('searchHref', () => {
  it('sets or removes a key on this page and keeps the rest', () => {
    window.history.replaceState(null, '', '/finance/invoices?status=open&sel=inv-1#top')
    expect(searchHref({ sel: 'inv-2' })).toBe('/finance/invoices?status=open&sel=inv-2')
    expect(searchHref({ sel: undefined })).toBe('/finance/invoices?status=open')
    expect(searchHref({ sel: '', status: undefined })).toBe('/finance/invoices')
  })
})

describe('MobileCardRow', () => {
  it('is a real link to the record on the phone', () => {
    const push = vi.fn()
    render(<ul><MobileCardRow title="Manisha Sherpa" meta="Grade 1 · Roll 1" href="/academics/students/s1" onPress={push} /></ul>)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/academics/students/s1')
    expect(fireEvent.click(link)).toBe(false)
    expect(push).toHaveBeenCalledTimes(1)
    expect(fireEvent.click(link, { metaKey: true })).toBe(true)
    expect(push).toHaveBeenCalledTimes(1)
  })
})
