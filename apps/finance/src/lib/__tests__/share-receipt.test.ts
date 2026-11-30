import { afterEach, describe, expect, it, vi } from 'vitest'
import { receiptFileName, shareOrDownloadPdf } from '../share-receipt'

const pdf = () => new Blob(['%PDF-1.4'], { type: 'application/pdf' })

afterEach(() => vi.restoreAllMocks())

describe('shareOrDownloadPdf', () => {
  it('opens the share sheet with the PDF when the phone can share files', async () => {
    const share = vi.fn(async (_data: { files: File[]; title: string }) => undefined)
    const nav = { canShare: vi.fn(() => true), share } as unknown as Navigator
    expect(await shareOrDownloadPdf(pdf(), 'RCP-1.pdf', 'Receipt RCP-1', nav)).toBe('shared')
    const sent = share.mock.calls[0]![0]
    expect(sent.title).toBe('Receipt RCP-1')
    expect(sent.files[0]!.name).toBe('RCP-1.pdf')
    expect(sent.files[0]!.type).toBe('application/pdf')
  })

  it('downloads the same PDF where files cannot be shared', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    URL.createObjectURL = vi.fn(() => 'blob:receipt')
    URL.revokeObjectURL = vi.fn()
    const nav = { canShare: () => false, share: vi.fn() } as unknown as Navigator
    expect(await shareOrDownloadPdf(pdf(), 'RCP-1.pdf', 'Receipt RCP-1', nav)).toBe('downloaded')
    expect(click).toHaveBeenCalledTimes(1)
    expect((nav as unknown as { share: ReturnType<typeof vi.fn> }).share).not.toHaveBeenCalled()
  })

  it('a dismissed share sheet is not an error', async () => {
    const nav = { canShare: () => true, share: vi.fn(async () => Promise.reject(Object.assign(new Error('dismissed'), { name: 'AbortError' }))) } as unknown as Navigator
    expect(await shareOrDownloadPdf(pdf(), 'RCP-1.pdf', 'Receipt', nav)).toBe('cancelled')
  })

  it('a share that fails for another reason is reported', async () => {
    const nav = { canShare: () => true, share: vi.fn(async () => Promise.reject(new Error('NotAllowedError'))) } as unknown as Navigator
    await expect(shareOrDownloadPdf(pdf(), 'RCP-1.pdf', 'Receipt', nav)).rejects.toThrow('NotAllowedError')
  })
})

describe('receiptFileName', () => {
  it('names the file after the receipt, or the payment when it has no number yet', () => {
    expect(receiptFileName('pay-12345678-abcd', 'RCP-1')).toBe('RCP-1.pdf')
    expect(receiptFileName('pay-12345678-abcd', null)).toBe('receipt-pay-1234.pdf')
  })
})
