import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  GENERATION_STALL_MS,
  isInProgress,
  isStalledGenerating,
  triggerBrowserDownload,
} from '../government-reports.helpers'
import type {
  ReportingSnapshot,
  ReportingSnapshotStatus,
} from '../government-reports.types'

function snap(overrides: Partial<ReportingSnapshot>): ReportingSnapshot {
  return {
    snapshotId: 's',
    schoolId: 'sch',
    templateId: 'IEMIS_NPL_CEHRD_FLASH_I',
    academicYearBs: '2083',
    status: 'generated',
    schemaVersion: 'v1',
    createdAt: '2026-06-01T00:00:00.000Z',
    createdBy: 'u',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  }
}

const ALL_STATUSES: ReportingSnapshotStatus[] = [
  'generating',
  'generated',
  'submitted',
  'verified',
  'failed',
]

describe('government-reports.helpers', () => {
  describe('isInProgress', () => {
    it('is true only while generating', () => {
      expect(isInProgress('generating')).toBe(true)
      for (const s of ALL_STATUSES.filter((x) => x !== 'generating')) {
        expect(isInProgress(s)).toBe(false)
      }
    })
  })

  describe('isStalledGenerating', () => {
    const start = Date.parse('2026-06-01T00:00:00.000Z')

    it('is false for a fresh generating snapshot', () => {
      expect(
        isStalledGenerating(snap({ status: 'generating' }), start + 1000),
      ).toBe(false)
    })

    it('is true once generating past the stall budget', () => {
      expect(
        isStalledGenerating(snap({ status: 'generating' }), start + GENERATION_STALL_MS + 1),
      ).toBe(true)
    })

    it('is false for non-generating statuses regardless of age', () => {
      expect(
        isStalledGenerating(snap({ status: 'generated' }), start + GENERATION_STALL_MS * 10),
      ).toBe(false)
    })
  })

  describe('triggerBrowserDownload', () => {
    afterEach(() => vi.restoreAllMocks())

    it('creates a transient anchor with the url + filename and clicks it', () => {
      // Use real DOM nodes (so appendChild/remove work) and only spy on click,
      // which jsdom would otherwise treat as an unimplemented navigation.
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      const append = vi.spyOn(document.body, 'appendChild')

      triggerBrowserDownload('https://s3/presigned?sig=x', 'IEMIS_NPL_CEHRD_FLASH_I_2083.csv')

      const el = append.mock.calls[0][0] as HTMLAnchorElement
      expect(el.tagName).toBe('A')
      expect(el.getAttribute('download')).toBe('IEMIS_NPL_CEHRD_FLASH_I_2083.csv')
      expect(el.href).toContain('https://s3/presigned')
      expect(click).toHaveBeenCalledTimes(1)
      // anchor is cleaned up
      expect(document.body.contains(el)).toBe(false)
    })
  })
})
