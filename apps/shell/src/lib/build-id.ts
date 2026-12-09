/**
 * This build's id (the commit on Vercel, a timestamp otherwise), set by the
 * shell's rsbuild config. The error page logs it and the service worker
 * versions its cache by it; "dev" in tests and the dev server.
 */
export function buildId(): string {
  const id = (import.meta.env as Record<string, string | undefined>).PUBLIC_BUILD_ID
  return id || 'dev'
}
