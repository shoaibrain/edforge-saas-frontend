import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PdfPaper } from '../PdfPaper'
import { loadPdfjs } from '../load-pdfjs'

vi.mock('../load-pdfjs', () => ({ loadPdfjs: vi.fn() }))

const destroy = vi.fn()
const renderPage = vi.fn(() => ({ promise: Promise.resolve() }))
const page = {
  getViewport: ({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale }),
  getTextContent: async () => ({ items: [{ str: 'Fee invoice', hasEOL: true }, { str: 'INV-0001', hasEOL: false }] }),
  render: renderPage,
}
const working = () => ({ getDocument: () => ({ destroy, promise: Promise.resolve({ getPage: async () => page }) }) })
const file = { arrayBuffer: async () => new ArrayBuffer(4) } as Blob

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500)
  vi.mocked(loadPdfjs).mockResolvedValue(working() as never)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('PdfPaper', () => {
  it('draws page one at the paper width and reads its words', async () => {
    const { container } = render(<PdfPaper file={file} label="Invoice INV-0001" />)
    await waitFor(() => expect(container.querySelector('.sr-only')).toBeTruthy())
    // One hidden block, a line to a line: not a paragraph each, and not run together.
    const words = container.querySelector('.sr-only')!
    expect(Array.from(words.childNodes, (n) => (n.nodeName === 'BR' ? '\n' : n.textContent)).join('')).toBe('Fee invoice\nINV-0001\n')
    expect(words.querySelector('p')).toBeNull()
    expect(container.querySelector('canvas')!.width).toBe(500)
    expect(renderPage).toHaveBeenCalledTimes(1)
  })

  it('leaves the dock to measure the paper, unless the file has the school\u2019s own colour', () => {
    expect(render(<PdfPaper label="Receipt" />).container.firstElementChild).not.toHaveAttribute('data-surface')
    expect(render(<PdfPaper label="ID card" marked />).container.firstElementChild).toHaveAttribute('data-surface', 'light')
  })

  it('says it is loading and fetches nothing before there is a file', () => {
    render(<PdfPaper label="Invoice" />)
    expect(screen.getByRole('status').textContent).toBe('Loading the document')
    expect(loadPdfjs).not.toHaveBeenCalled()
  })

  it('says to connect when offline with no file', () => {
    render(<PdfPaper label="Invoice" offline />)
    expect(screen.getByRole('status').textContent).toBe('Connect to see this document')
  })

  it('offers to try again when the file could not be fetched', async () => {
    const onRetry = vi.fn()
    render(<PdfPaper label="Invoice" failed onRetry={onRetry} />)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('draws again after a file it could not read is retried', async () => {
    vi.mocked(loadPdfjs).mockRejectedValueOnce(new Error('chunk'))
    render(<PdfPaper file={file} label="Invoice" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText(/Fee invoice/)).toBeTruthy())
  })

  it('lets the document go when it leaves the page', async () => {
    const view = render(<PdfPaper file={file} label="Invoice" />)
    await screen.findByText(/Fee invoice/)
    view.unmount()
    expect(destroy).toHaveBeenCalled()
  })
})
