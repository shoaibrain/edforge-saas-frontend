/** A public link's token is its only credential: page analytics must never receive it. */
export const scrubAddress = <E extends { url: string }>(event: E): E => ({ ...event, url: event.url.replace(/\/public-inquiries\/[^/?#]+/, '/public-inquiries/[token]') })
