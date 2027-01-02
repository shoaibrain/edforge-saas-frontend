import type { FamilyListResponseDto } from '@aibrains/shared-types'

/** Who each child's family is, by name: never anyone marked "no contact". */
export function readState(families: FamilyListResponseDto['items'] | undefined) {
  if (!families) return { parents: undefined }
  const parents = new Map<string, string[]>()
  for (const family of families) {
    for (const g of family.guardians ?? []) {
      if (g.contactRestricted) continue
      const name = `${g.firstName} ${g.lastName}`.trim()
      for (const { studentId } of g.students) {
        const names = parents.get(studentId) ?? []
        if (!names.includes(name)) parents.set(studentId, [...names, name])
      }
    }
  }
  return { parents }
}
