/**
 * Utility Functions
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatSchoolDate } from '@edforge/date-utils'
import { i18n } from '@edforge/i18n'

/**
 * Merge Tailwind CSS classes with clsx
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** A date in the school's calendar, in the UI language: "1 Shrawan 2081 · Jul 16, 2024" on Bikram Sambat. */
export function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return '—'
  return formatSchoolDate(dateStr, 'medium', { language: i18n.language, secondary: true })
}

/**
 * Format an employment type slug to title case (e.g. "full_time" → "Full Time")
 */
export function formatEmploymentType(type: string | undefined): string {
  if (!type) return '—'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

