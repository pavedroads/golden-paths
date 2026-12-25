// Puts values into a page: html`<p>Hello, ${name}</p>`. Every value is made harmless, so a name can't become a script.
class Html { text: string; constructor(text: string) { this.text = text } }

const SIGNS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const harmless = (value: unknown): string => value instanceof Html ? value.text
  : Array.isArray(value) ? value.map(harmless).join('') : String(value ?? '').replace(/[&<>"']/g, sign => SIGNS[sign])

/** A part of a page. It can stand in another one, alone or in a list. `.text` is what goes to the browser. */
export const html = (parts: TemplateStringsArray, ...values: unknown[]): Html => new Html(String.raw({ raw: parts }, ...values.map(harmless)))
