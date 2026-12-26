import { useLayoutEffect } from 'react'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'

/** On a phone the frame draws the page's large title, and the school's name under it for a person with several. */
export function usePhoneTitle(title: string, phone: boolean): void {
  useLayoutEffect(() => {
    if (!phone) return
    const chrome = publishPhoneChrome({ chrome: 'root', title, hideTabBar: false })
    return chrome.release
  }, [title, phone])
}
