/** "Room 107", whether the school named the room "107" or already "Room 107". */
export function roomLabel(name: string, label: (room: string) => string): string {
  return /^\s*(room|कोठा)(\s|$)/i.test(name) ? name : label(name)
}
