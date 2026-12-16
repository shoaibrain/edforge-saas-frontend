export interface SetupWarning {
  code: string
  message: string
}

/** One calm line for every notice a save returned, in the form's language; an unknown code shows the server's text. */
export function setupWarningText(
  warnings: readonly SetupWarning[] | undefined,
  translate: (key: string, options: { defaultValue: string }) => string,
): string | null {
  if (!warnings?.length) return null
  return warnings.map((w) => translate(`saved.setupWarnings.${w.code}`, { defaultValue: w.message })).join(' ')
}
