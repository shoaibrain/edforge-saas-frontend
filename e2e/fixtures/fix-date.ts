import type { Page } from '@playwright/test'

/**
 * Fix the page's `Date` at one moment. Call before page.goto.
 * Not page.clock.setFixedTime: that also replaces the timers, and in Safari
 * they can stall, so the page never redraws.
 */
export async function fixDate(page: Page, at: Date | number | string): Promise<void> {
  await page.addInitScript((time) => {
    const Real = Date
    globalThis.Date = new Proxy(Real, {
      construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [time], newTarget),
      apply: () => new Real(time).toString(),
      get: (target, key, receiver) => (key === 'now' ? () => time : Reflect.get(target, key, receiver)),
    })
    // An Intl formatter called with no date reads the real clock.
    const proto = Intl.DateTimeFormat.prototype
    const format = Object.getOwnPropertyDescriptor(proto, 'format')!.get!
    Object.defineProperty(proto, 'format', {
      configurable: true,
      get(this: Intl.DateTimeFormat) {
        const bound = format.call(this) as (date?: Date | number) => string
        return (date?: Date | number) => bound(date ?? time)
      },
    })
    const toParts = proto.formatToParts
    proto.formatToParts = function (this: Intl.DateTimeFormat, date?: Date | number) {
      return toParts.call(this, date ?? time)
    }
  }, new Date(at).getTime())
}
