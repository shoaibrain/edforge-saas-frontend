/** What stopped the button, above it, in one sentence with what to do (`.obsaid`). */
export function Said({ title, children }: { title: string; children: string }) {
  return (
    <div role="alert" className="mt-1 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3.5 text-[rgb(var(--text-primary))]">
      <b className="text-base leading-5.5">{title}</b>
      <p className="mt-0.5 mb-0 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">{children}</p>
    </div>
  )
}
