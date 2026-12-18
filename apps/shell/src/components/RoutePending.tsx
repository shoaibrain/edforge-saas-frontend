/**
 * What a route shows when it is still loading after the router's 400ms
 * (M-14): a page title bar over list rows, faded in. A route with a different
 * shape sets its own `pendingComponent` from the Skeleton parts.
 */
import { LoadingState, SkeletonRows, SkeletonTitle, useIsPhone } from '@edforge/ui'

export function RoutePending() {
  const phone = useIsPhone()
  return (
    <LoadingState delayMs={0} className="px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-4">
        <SkeletonTitle size="title-1" width={phone ? '55%' : '240px'} />
        <SkeletonRows rows={8} value={!phone} />
      </div>
    </LoadingState>
  )
}
