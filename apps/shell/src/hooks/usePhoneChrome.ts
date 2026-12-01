import { useSyncExternalStore } from 'react'
import { getPhoneChrome, subscribePhoneChrome, type PhoneChrome } from '@edforge/config/phone-chrome'

/** The chrome the page on screen declared through MobilePageFrame (#717 plan §1.3), or null. */
export function usePhoneChrome(): PhoneChrome | null {
  return useSyncExternalStore(subscribePhoneChrome, getPhoneChrome, () => null)
}
