/**
 * Boarders a leader has to check on: marked absent at night, or in
 * a residence that took none last night. The server has no "missing" mark; an
 * absent boarder with no leave is one.
 */
import type { RollCallAlertsResponseDto } from '@aibrains/shared-types'

export interface NightCheckItem {
  key: string
  title: string
  sub: string
  residenceId: string
  /** The night the attendance is keyed to. */
  night: string
}

export function nightCheck(tonight: RollCallAlertsResponseDto | undefined, lastNight: RollCallAlertsResponseDto | undefined): NightCheckItem[] {
  const items: NightCheckItem[] = []
  const listed = new Set<string>()
  // A sheet saved tonight that doesn't list the boarder as absent has accounted for them.
  const savedTonight = (residenceId: string) => !!tonight && !tonight.notTaken.some((r) => r.residenceId === residenceId)
  // Tonight first, so a boarder absent both nights is shown once, at the newer roll call.
  for (const [read, when] of [[tonight, 'tonight'], [lastNight, 'last night']] as const) {
    for (const a of read?.absent ?? []) {
      if (listed.has(a.studentId) || (when === 'last night' && savedTonight(a.residenceId))) continue
      listed.add(a.studentId)
      items.push({
        key: `absent-${a.studentId}`,
        title: `${a.studentName ?? 'A boarder'} was missing ${when}`,
        sub: a.note ? `${a.residenceName} · ${a.note}` : a.residenceName,
        residenceId: a.residenceId,
        night: read!.date,
      })
    }
  }
  // Only last night: tonight's may simply not be due yet.
  for (const r of lastNight?.notTaken ?? []) {
    items.push({
      key: `not-taken-${r.residenceId}`,
      title: `${r.residenceName} didn’t take attendance last night`,
      sub: `${r.residents} ${r.residents === 1 ? 'boarder' : 'boarders'} not checked`,
      residenceId: r.residenceId,
      night: lastNight!.date,
    })
  }
  return items
}
