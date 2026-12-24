/** What a query is about, for the heading that says so (S-4): "Take a payment from…", "Grade 8 B". */
export interface Understood {
  kind: 'pay' | 'invoice' | 'class' | 'plain'
  /** What is left to look for: the name, the number, "8 B". */
  term: string
}

const PAY = /^(?:take\s+(?:a\s+)?payment(?:\s+from)?|pay|payment|भुक्तानी(?:\s+लिनुहोस्)?)\s+(.+)$/iu
const INVOICE = /^(?:inv(?:oice)?|बिल)[\s#:-]*(\d[\d-]*)$/iu
const CLASS = /^(?:(?:grade|class|कक्षा)\s*)?(1[0-2]|[1-9])[\s-]*([a-z])$/iu

/** A phone number stays plain: matching one waits for the server (edforge #2402). */
export function understand(query: string): Understood {
  const text = query.trim().replace(/\s+/g, ' ')
  const pay = PAY.exec(text)
  if (pay) return { kind: 'pay', term: pay[1] }
  const invoice = INVOICE.exec(text)
  if (invoice) return { kind: 'invoice', term: invoice[1] }
  const section = CLASS.exec(text)
  if (section) return { kind: 'class', term: `${section[1]} ${section[2].toUpperCase()}` }
  return { kind: 'plain', term: text }
}
