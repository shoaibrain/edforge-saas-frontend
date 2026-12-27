/** "203" reads "Room 203"; a room with its own words ("Room 203", "Science lab") reads as typed. */
export function roomText(room: string, numbered: (room: string) => string): string {
  return /^\D/.test(room) ? room : numbered(room)
}
