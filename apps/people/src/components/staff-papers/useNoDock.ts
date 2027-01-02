import { useEffect } from 'react'
import { getPhoneChrome, publishPhoneChrome } from '@edforge/config/phone-chrome'

/** The phone's dock steps aside while a sheet stands over the page. */
export function useNoDock(aside: boolean) {
  useEffect(() => {
    if (!aside) return
    const handle = publishPhoneChrome({ ...(getPhoneChrome() ?? { title: '' }), hideTabBar: true })
    return () => handle.release()
  }, [aside])
}
