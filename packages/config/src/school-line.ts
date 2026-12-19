/**
 * The school line (kit `schoolLine`): with several schools, the school's name under a root page's
 * large title opens the school list. The shell owns it and draws it under the phone's large title;
 * an iPad page draws its own head, so it asks for the shell's line here and puts it between the
 * title and the sub line, where the approved frames draw it. The line draws nothing for one school.
 *
 * Kept on `globalThis` so the shell and every module share one copy.
 */
import type { ComponentType } from 'react'

const KEY = '__edforgeSchoolLine'

type Holder = typeof globalThis & { [KEY]?: ComponentType }

/** The shell hands over its school line once, at load. */
export function provideSchoolLine(line: ComponentType): void {
  ;(globalThis as Holder)[KEY] = line
}

/** The shell's school line, or undefined outside the shell (a module run on its own). */
export function schoolLine(): ComponentType | undefined {
  return (globalThis as Holder)[KEY]
}
