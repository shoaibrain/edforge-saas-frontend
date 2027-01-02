/** The school's attendance devices, as the Attendance devices screen draws them. Times are Mountain time on the sample day. */
import { SAMPLE, relatedId, samplePersona } from './index'

const ADMIN = samplePersona('admin').userId

const device = (n: number, label: string, location: string, accepts: 'rfid_card' | 'qr', lastSeenAt: string, keyIssuedAt: string) => ({
  schoolId: SAMPLE.school.id,
  deviceId: relatedId(SAMPLE.school.id, `de${String(n).padStart(6, '0')}`),
  label,
  location,
  accepts: [accepts],
  status: 'active' as const,
  keyHint: `k${n}y${n}`,
  keyIssuedAt,
  lastSeenAt,
  createdAt: keyIssuedAt,
  createdBy: ADMIN,
  updatedAt: keyIssuedAt,
  updatedBy: ADMIN,
  version: 1,
})

export const DEVICES = [
  device(1, 'Main gate card reader', 'Main gate', 'rfid_card', '2027-02-10T17:47:30.000Z', '2027-01-23T17:00:00.000Z'),
  device(2, 'Main gate QR scanner', 'Main gate', 'qr', '2027-02-10T17:46:00.000Z', '2027-01-23T17:05:00.000Z'),
  device(3, 'Staff room reader', 'Staff room door', 'rfid_card', '2027-02-10T17:31:00.000Z', '2027-01-25T17:00:00.000Z'),
  device(4, 'Back gate reader', 'Back gate, by the bus stop', 'rfid_card', '2027-02-10T17:12:00.000Z', '2027-02-01T17:00:00.000Z'),
]

/** A library reader revoked earlier: not listed, and its place is still one the school has named. */
const REVOKED = { ...device(0, 'Old library reader', 'Library door', 'rfid_card', '2027-01-20T17:00:00.000Z', '2027-02-05T17:00:00.000Z'), status: 'retired' as const }

/** What the server answers: every device, revoked ones too. */
export const ALL_DEVICES = [...DEVICES, REVOKED]

/** The same four with the back gate reader quiet since yesterday 3:12 PM. */
export const DEVICES_ONE_QUIET = ALL_DEVICES.map((d) => (d.label === 'Back gate reader' ? { ...d, lastSeenAt: '2027-02-09T22:12:00.000Z' } : d))

/** What registering the library reader answers: the device, and its key in this answer only. Not a real key. */
export const NEW_DEVICE = {
  device: { ...device(5, 'Library reader', 'Library door', 'rfid_card', '', '2027-02-10T17:49:00.000Z'), lastSeenAt: undefined },
  deviceKey: '7QK4M2XR9TPZWV3AH8NCJ6FD',
}
