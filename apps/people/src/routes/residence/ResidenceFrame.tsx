import { MobilePageFrame, PageSchoolLine, useIsPhone } from '@edforge/ui'

/**
 * A page reached from the Residence overview. A phone names it in the shell's
 * bar with the school under it; wider screens draw `head`.
 */
export function ResidenceFrame({ title, sub, head, schoolLine = false, children }: { title: string; sub?: string; head: React.ReactNode; schoolLine?: boolean; children: React.ReactNode }) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={title} titleDisplay="content" className="bg-transparent">
        {/* The frame already pads the page; the root frame's own 16 px would double it. */}
        <div className="-mx-4 flex flex-col">
          {schoolLine && <PageSchoolLine />}
          {sub && <p className="mt-0 mb-4 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
          {children}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex w-full flex-col gap-4">
      {head}
      {children}
    </div>
  )
}
