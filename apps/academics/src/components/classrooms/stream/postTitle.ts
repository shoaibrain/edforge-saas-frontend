/** The sheet has one message field; its first sentence or line names the post. */
export function postTitle(message: string): string {
  const first = message.trim().split('\n')[0].split(/(?<=[.?!।])\s/)[0].replace(/[.।]$/, '')
  return first.length > 80 ? `${first.slice(0, 79).trimEnd()}…` : first
}
