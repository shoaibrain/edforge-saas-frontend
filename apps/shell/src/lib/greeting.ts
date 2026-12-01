/**
 * Time-based Greeting Utility
 *
 * Provides personalized greetings based on the time of day,
 * inspired by Notion's elegant "Good morning/afternoon/evening" approach.
 * Supports i18n via an optional translation function parameter.
 */

import type { TFunction } from 'i18next'

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

/** The hour (0–23) in a time zone, or the device's hour when none is given or it is not a real zone. */
function hourIn(now: Date, timeZone?: string): number {
  if (!timeZone) return now.getHours()
  try {
    return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now))
  } catch {
    return now.getHours()
  }
}

/** The time of day at the school: pass the school's time zone, not the device's. */
export function getTimeOfDay(timeZone?: string, now: Date = new Date()): TimeOfDay {
  const hour = hourIn(now, timeZone)

  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

/**
 * Get a time-based greeting message.
 * When a translation function is provided, uses i18n keys from the dashboard namespace.
 */
export function getGreeting(firstName?: string, t?: TFunction, timeZone?: string, now?: Date): string {
  const timeOfDay = getTimeOfDay(timeZone, now)
  const key = timeOfDay === 'night' ? 'evening' : timeOfDay

  let greeting: string
  if (t) {
    greeting = t(`greeting.${key}`)
  } else {
    const fallbacks: Record<TimeOfDay, string> = {
      morning: 'Good morning',
      afternoon: 'Good afternoon',
      evening: 'Good evening',
      night: 'Good evening',
    }
    greeting = fallbacks[timeOfDay]
  }

  return firstName ? `${greeting}, ${firstName}` : greeting
}

/**
 * Format current date in a friendly way.
 * Uses the provided locale for Intl formatting.
 */
export function formatCurrentDate(locale = 'en-US'): string {
  return new Date().toLocaleDateString(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
}

/**
 * Format time in 12-hour format
 */
export function formatTime(date: Date, locale = 'en-US'): string {
  return date.toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}
