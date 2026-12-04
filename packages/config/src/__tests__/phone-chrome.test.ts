/**
 * The phone chrome channel (#717 plan §1.3, #756 §4.2): a stack of what each
 * mounted page declared, and the pushed screen's actions for the dock.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPhoneChrome, publishPhoneChrome, subscribePhoneChrome, type PhoneChromeHandle } from '../phone-chrome'

const handles: PhoneChromeHandle[] = []
const publish = (...args: Parameters<typeof publishPhoneChrome>) => {
  const handle = publishPhoneChrome(...args)
  handles.push(handle)
  return handle
}

afterEach(() => {
  handles.splice(0).forEach((h) => h.release())
})

describe('phone chrome channel', () => {
  it('publishes the primary and secondary actions of a pushed screen', () => {
    const take = vi.fn()
    publish({
      chrome: 'pushed',
      title: 'Class 7 B',
      hideTabBar: false,
      primaryAction: { label: 'Take attendance', onPress: take },
      secondaryAction: { label: 'Enter marks', onPress: vi.fn(), enabled: false },
    })
    const chrome = getPhoneChrome()
    expect(chrome?.primaryAction?.label).toBe('Take attendance')
    expect(chrome?.secondaryAction?.enabled).toBe(false)
    chrome?.primaryAction?.onPress()
    expect(take).toHaveBeenCalledTimes(1)
  })

  it('swaps a new handler in place without notifying; a new label, icon or enabled state notifies', () => {
    const listener = vi.fn()
    const unsubscribe = subscribePhoneChrome(listener)
    const first = vi.fn()
    const second = vi.fn()
    const handle = publish({ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: first } })
    listener.mockClear()

    handle.update({ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: second } })
    expect(listener).not.toHaveBeenCalled()
    getPhoneChrome()?.primaryAction?.onPress()
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()

    handle.update({ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: second, enabled: false } })
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('tells the shell when the page has a sticky accessory', () => {
    const listener = vi.fn()
    const unsubscribe = subscribePhoneChrome(listener)
    const handle = publish({ chrome: 'root', title: 'Students', hideTabBar: false })
    listener.mockClear()
    handle.update({ chrome: 'root', title: 'Students', hideTabBar: false, accessory: true })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getPhoneChrome()?.accessory).toBe(true)
    unsubscribe()
  })

  it('hands back the value under a released entry', () => {
    publish({ chrome: 'root', title: 'Academics', hideTabBar: false })
    const top = publish({ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false })
    expect(getPhoneChrome()?.title).toBe('Class 7 B')
    top.release()
    expect(getPhoneChrome()?.title).toBe('Academics')
  })
})
