import { isListedSchool } from './listed-school'
import { SAMPLE_BUILD } from './sample-build'

/** True only in the mocked-API capture build, signed in to its sample school: a 'sample' flag's rule, for what is not a flag. */
export function isSampleCapture(signedInTo: () => string | undefined): boolean {
  // Asked first, so a real build never even reads who is signed in.
  if (!SAMPLE_BUILD) return false
  return isListedSchool(signedInTo())
}
