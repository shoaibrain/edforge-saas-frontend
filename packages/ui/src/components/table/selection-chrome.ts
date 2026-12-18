/**
 * A phone list in selection mode (DT-4): the dock becomes Done plus the
 * likely bulk action, through the phone-chrome channel, for as long as the
 * mode lasts. The list's own sticky bar carries "3 selected".
 */
import { useLayoutEffect, useRef } from 'react'
import { publishPhoneChrome, type PhoneChrome, type PhoneChromeAction, type PhoneChromeHandle } from '@edforge/config/phone-chrome'

export interface SelectionChrome {
  title: string
  done: PhoneChromeAction
  action?: PhoneChromeAction
}

export function useSelectionChrome(value: SelectionChrome | null): void {
  const handle = useRef<PhoneChromeHandle | null>(null)
  useLayoutEffect(() => {
    if (!value) {
      handle.current?.release()
      handle.current = null
      return
    }
    const chrome: PhoneChrome = {
      chrome: 'pushed',
      title: value.title,
      hideTabBar: false,
      accessory: true,
      back: value.done,
      primaryAction: value.action,
    }
    if (handle.current) handle.current.update(chrome)
    else handle.current = publishPhoneChrome(chrome)
  })
  useLayoutEffect(
    () => () => {
      handle.current?.release()
      handle.current = null
    },
    [],
  )
}
