/**
 * Runs a planned shift save in the server's order: the shift's own
 * ClassPeriods first (so the bell can name them by id), then the grades it
 * takes off other shifts, then the bell, then set-default. When a step after
 * the periods fails, the grades go back on their shifts and the result names
 * the periods already saved.
 */
import type { BellScheduleResponseDto, ClassPeriodResponseDto, CreateBellScheduleDto, CreateClassPeriodDto, UpdateBellScheduleDto, UpdateClassPeriodDto } from '@edforge/types/scheduling'
import type { Release, ShiftSavePlan } from './shift-draft'

export interface ShiftWriteApi {
  createPeriod: (body: CreateClassPeriodDto) => Promise<ClassPeriodResponseDto>
  updatePeriod: (periodId: string, body: UpdateClassPeriodDto) => Promise<unknown>
  createBell: (body: CreateBellScheduleDto) => Promise<BellScheduleResponseDto>
  updateBell: (bellScheduleId: string, body: UpdateBellScheduleDto) => Promise<BellScheduleResponseDto>
  setDefault: (bellScheduleId: string) => Promise<unknown>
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
    bell = 'create' in body ? await api.createBell(body.create) : await api.updateBell(body.id, body.update)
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
