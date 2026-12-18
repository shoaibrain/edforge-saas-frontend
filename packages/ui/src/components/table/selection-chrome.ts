/**
 * A phone list in selection mode (DT-4), as the review's phone draws it: the
 * screen's title says "3 selected", the top bar's action becomes "Select all
 * 26" (or "Deselect all"), and the dock becomes Done plus the likely bulk
 * action, for as long as the mode lasts. Published through the phone-chrome
 * channel on top of the screen's own chrome, keeping its kind, so a root
 * screen keeps its bar and you.
 */
import { useEffect, useRef } from 'react'
import {
  getPhoneChrome,
  publishPageActions,
  publishPhoneChrome,
  type BarAction,
  type PageActionsHandle,
  type PhoneChrome,
  type PhoneChromeAction,
  type PhoneChromeHandle,
} from '@edforge/config/phone-chrome'

export interface SelectionChrome {
  title: string
  done: PhoneChromeAction
  action?: PhoneChromeAction
  /** The top bar's action while selecting: select all, or deselect all. */
  bar?: BarAction
}

type Press = 'done' | 'action' | 'bar'

export function useSelectionChrome(value: SelectionChrome | null): void {
  const chrome = useRef<PhoneChromeHandle | null>(null)
  const bar = useRef<PageActionsHandle | null>(null)
  const kind = useRef<PhoneChrome['chrome']>(undefined)
  // The channel keeps the actions it was handed and only redraws on a new label; presses go to the latest.
  const presses = useRef<Partial<Record<Press, () => void>>>({})
  const latest = <T extends PhoneChromeAction | undefined>(action: T, key: Press): T => {
    presses.current[key] = action?.onPress
    return (action ? { ...action, onPress: () => presses.current[key]?.() } : action) as T
  }
  // After layout effects: a list that opens already selecting (?selecting=1) publishes above the page frame around it, which publishes in its own layout effect.
  useEffect(() => {
    if (!value) {
      chrome.current?.release()
      chrome.current = null
      bar.current?.release()
      bar.current = null
      return
    }
    if (!chrome.current) kind.current = getPhoneChrome()?.chrome ?? 'root'
    const next: PhoneChrome = {
      chrome: kind.current,
      title: value.title,
      hideTabBar: false,
      accessory: true,
      back: latest(value.done, 'done'),
      primaryAction: latest(value.action, 'action'),
    }
    if (chrome.current) chrome.current.update(next)
    else chrome.current = publishPhoneChrome(next)
    const barAction = latest(value.bar, 'bar')
    if (!barAction) {
      bar.current?.release()
      bar.current = null
    } else if (bar.current) bar.current.update({ actions: [barAction] })
    else bar.current = publishPageActions({ actions: [barAction] })
  })
  useEffect(
    () => () => {
      chrome.current?.release()
      chrome.current = null
      bar.current?.release()
      bar.current = null
    },
    [],
  )
}
