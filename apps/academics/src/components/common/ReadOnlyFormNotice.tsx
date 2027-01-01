/**
 * ReadOnlyFormNotice — what a form page shows to someone who may look but not
 * change (R-10, one NoAccess pattern): the page's real title, one way back,
 * and a neutral notice that says who can help. No form whose save the server
 * refuses, and no empty slab around the notice.
 *
 * Phone: a pushed screen whose bar carries "‹ {back}", so the page draws no
 * second back link. Tablet and desktop: one back link above the title.
 */
import { ArrowLeft, Lock } from 'lucide-react'
import { MobilePageFrame } from '@edforge/ui'
import { backTo, type AppPath } from '@edforge/config/back'
import { appLinkClick } from '@edforge/config/school-context-channel'

export interface ReadOnlyFormNoticeProps {
  /** The page's own name: "Edit Science", never a create title on an edit page. */
  title: string
  /** Why the form isn't shown and who can help, in plain words. */
  message: string
  /** The one way back: the screen the person came from. */
  back: { label: string; href: AppPath }
}

export function ReadOnlyFormNotice({ title, message, back }: ReadOnlyFormNoticeProps) {
  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <MobilePageFrame
        title={title}
        chrome="pushed"
        back={backTo(back.label, back.href)}
        desktopHeader={
          <div className="mx-auto w-full max-w-3xl px-6 pt-6">
            <a
              href={back.href}
              onClick={appLinkClick(back.href)}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {back.label}
            </a>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{title}</h1>
          </div>
        }
      >
        <div className="mx-auto w-full max-w-3xl px-4 pb-6 pt-4 md:px-6">
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[rgb(var(--border-secondary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-base leading-relaxed text-[rgb(var(--text-primary))]"
          >
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <p>{message}</p>
          </div>
        </div>
      </MobilePageFrame>
    </div>
  )
}
