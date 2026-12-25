/** The API address of the mocked build (scripts/capture-flags.mjs MOCKED_API), where pages are captured and tested. */
const MOCKED_API = 'http://localhost:9999'

/**
 * The public sign-up switch. Off in every build for a real API unless
 * PUBLIC_SIGNUP=on; the mocked build has it so the pages can be tested.
 * Off means no /signup route and no sign-up chunk.
 */
export function signupDefines(env: Readonly<Record<string, string | undefined>>, apiUrl: string | undefined): Record<string, string> {
  const on = env.PUBLIC_SIGNUP === 'on' || apiUrl === MOCKED_API
  return { 'import.meta.env.PUBLIC_SIGNUP': JSON.stringify(on ? 'on' : '') }
}
