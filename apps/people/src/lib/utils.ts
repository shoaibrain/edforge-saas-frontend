/**
 * Utility Functions
 */

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatSchoolDate } from '@edforge/date-utils'

/**
 * Merge Tailwind CSS classes with clsx
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format a date string to a human-readable format (e.g. "Jan 15, 2025")
 */
export function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return '—'
  return formatSchoolDate(dateStr, 'medium', { calendar: 'gregorian' })
}

/**
 * Format an employment type slug to title case (e.g. "full_time" → "Full Time")
 */
export function formatEmploymentType(type: string | undefined): string {
  if (!type) return '—'
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

