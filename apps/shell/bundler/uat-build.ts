/** The API address of the mocked build (scripts/capture-flags.mjs MOCKED_API), where pages are captured and scored. */
const MOCKED_API = 'http://localhost:9999'

type Env = Readonly<Record<string, string | undefined>>

/**
 * Marks the builds that draw pages still on trial (`uatOnly` in a place's
 * roles.ts): Vercel's preview of the `uat` branch and the mocked capture
 * build. Everything else, a production build of `main` or of a promoted
 * `uat` deployment included, is left unmarked and keeps the current pages.
 */
export function uatPagesDefines(env: Env, apiUrl: string | undefined): Record<string, string> {
  const onTrial = (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'uat') || apiUrl === MOCKED_API
  return { 'import.meta.env.PUBLIC_UAT_PAGES': JSON.stringify(onTrial ? 'on' : '') }
}
