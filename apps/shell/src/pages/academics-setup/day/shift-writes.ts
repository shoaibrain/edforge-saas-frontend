/**
 * Runs a planned shift save in the server's order: the shift's own
 * ClassPeriods first (so the bell can name them by id), then the grades it
 * takes off other shifts, then the bell, then set-default. When a step after
 * the periods fails, the grades go back on their shifts and the result names
 * the periods already saved.
 */
import type { BellScheduleResponseDto, ClassPeriodResponseDto, CreateBellScheduleDto, CreateClassPeriodDto, UpdateBellScheduleDto, UpdateClassPeriodDto } from '@edforge/types/scheduling'
import { readDomainCode } from '@edforge/api-client/errors'
import type { Release, ShiftSavePlan } from './shift-draft'

export interface ShiftWriteApi {
  createPeriod: (body: CreateClassPeriodDto) => Promise<ClassPeriodResponseDto>
  updatePeriod: (periodId: string, body: UpdateClassPeriodDto) => Promise<unknown>
  createBell: (body: CreateBellScheduleDto) => Promise<BellScheduleResponseDto>
  updateBell: (bellScheduleId: string, body: UpdateBellScheduleDto) => Promise<BellScheduleResponseDto>
  setDefault: (bellScheduleId: string) => Promise<unknown>
  /**
   * Asked when the server refuses the bell because it starts before today and
   * would end other bells in the past (409 BELL_BACKDATED_SWAP); true resends it confirmed.
   */
  confirmBackdated?: (error: unknown) => Promise<boolean>
  /**
   * Asked when a school-wide bell would end bells that time grades (409
   * BELL_SUPERSEDES, backend PR 1755); true resends it with confirmSupersede.
   */
  confirmSupersede?: (error: unknown) => Promise<boolean>
}

export type ShiftSaveResult =
  | { ok: true; bell: BellScheduleResponseDto; defaultError?: unknown }
  | { ok: false; error: unknown; savedPeriods: string[] }

async function putBack(api: ShiftWriteApi, done: readonly Release[]) {
  for (const r of [...done].reverse()) await api.updateBell(r.bellScheduleId, { gradeLevels: r.before }).catch(() => undefined)
}

export async function runShiftSave(plan: ShiftSavePlan, api: ShiftWriteApi): Promise<ShiftSaveResult> {
  const savedPeriods: string[] = []
  const made = new Map<string, string>()
  try {
    for (const w of plan.periods) {
      if (w.create) made.set(w.blockId, (await api.createPeriod(w.create)).periodId)
      else await api.updatePeriod(w.periodId!, w.update!)
      savedPeriods.push(w.name)
    }
  } catch (error) {
    return { ok: false, error, savedPeriods }
  }

  const released: Release[] = []
  let bell: BellScheduleResponseDto
  try {
    for (const r of plan.releases) {
      await api.updateBell(r.bellScheduleId, { gradeLevels: r.after })
      released.push(r)
    }
    const body = plan.bell(made)
    // shared-types on npm does not type confirmBackdatedSwap or confirmSupersede yet (backend PRs 1745, 1755).
    const flags: { confirmBackdatedSwap?: true; confirmSupersede?: true } = {}
    const write = () => ('create' in body ? api.createBell({ ...body.create, ...flags }) : api.updateBell(body.id, { ...body.update, ...flags }))
    const confirmed = async (error: unknown): Promise<boolean> => {
      const code = readDomainCode(error)
      if (code === 'BELL_BACKDATED_SWAP' && !flags.confirmBackdatedSwap && api.confirmBackdated && (await api.confirmBackdated(error))) flags.confirmBackdatedSwap = true
      else if (code === 'BELL_SUPERSEDES' && !flags.confirmSupersede && api.confirmSupersede && (await api.confirmSupersede(error))) flags.confirmSupersede = true
      else return false
      return true
    }
    for (;;) {
      try {
        bell = await write()
        break
      } catch (error) {
        if (!(await confirmed(error))) throw error
      }
    }
  } catch (error) {
    await putBack(api, released)
    return { ok: false, error, savedPeriods }
  }

  if (!plan.setDefault) return { ok: true, bell }
  try {
    await api.setDefault(bell.bellScheduleId)
    return { ok: true, bell }
  } catch (defaultError) {
    return { ok: true, bell, defaultError }
  }
}
