/**
 * The reviewed Academics screen a path opens, so a refusal at the Academics
 * gate names that screen in the review's words (AccessFallback).
 */
export type AcademicsScreen = 'overview' | 'students' | 'admit' | 'import' | 'classes' | 'classroom' | 'exams' | 'examsNew' | 'exam' | 'curriculum'

/** Screens whose page title is a fixed name: the overview's is a headline from data, a classroom or an exam is named by its record. */
export const SCREEN_TITLES = new Set<AcademicsScreen>(['students', 'admit', 'import', 'classes', 'exams', 'examsNew', 'curriculum'])

export function academicsScreen(pathname: string): AcademicsScreen | null {
  const [, root, section, item] = pathname.replace(/\/+$/, '').split('/')
  if (root !== 'academics') return null
  if (!section) return 'overview'
  if (section === 'students') return item === 'new' ? 'admit' : item === 'import' ? 'import' : 'students'
  if (section === 'classrooms') return item && item !== 'create' ? 'classroom' : 'classes'
  if (section === 'exams') return item === 'new' || item === 'plan' ? 'examsNew' : item ? 'exam' : 'exams'
  if (section === 'curriculum') return 'curriculum'
  return null
}
