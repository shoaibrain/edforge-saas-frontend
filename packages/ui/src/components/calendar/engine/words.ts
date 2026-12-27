const PAIRS: readonly [RegExp, string][] = [
  [/(Grades?|Rooms?|Period) (?=\d)/g, '$1\u00a0'],
  [/(\d+) (to) (?=\d)/g, '$1\u00a0$2\u00a0'],
  [/(\d) ([A-Z])(?!\w)/g, '$1\u00a0$2'],
]

/** Holds a number to its word where a narrow tile wraps: "Grade 9", "8 to 12" and "10 A" never split. */
export const keepTogether = (text: string): string => PAIRS.reduce((s, [find, put]) => s.replace(find, put), text)
