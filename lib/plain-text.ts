/**
 * Turn pasted, styled text into regular text.
 *
 * Posts copied from Facebook, LinkedIn, or flyers often carry "fonts" that are really
 * special Unicode letters (𝗕𝗼𝗹𝗱, 𝘐𝘵𝘢𝘭𝘪𝘤, 𝙼𝚘𝚗𝚘, Ⓒⓘⓡⓒⓛⓔⓓ, ｗｉｄｅ), fake underlines and
 * strikethroughs made of combining marks, markdown emphasis, or stray HTML tags.
 * This keeps the words and drops the styling. Accented letters (ñ, é) and emoji stay.
 */

// Combining marks used only to fake underline, overline, or strikethrough
const DECORATION_MARKS = /[̱̅-̸⃒⃓⃥⃫͇͍]/g
// Zero-width characters and soft hyphens that sneak in with copied text
const INVISIBLE = /[­​‌‎‏⁠﻿]/g

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

export function toPlainText(value: string | null | undefined): string {
  if (!value) return ''
  let s = String(value)

  // HTML: keep line breaks, drop every tag, decode the common entities
  s = s
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e: string) => ENTITIES[e])

  // Unicode "fonts" (bold, italic, script, double-struck, circled, full-width) → regular letters.
  // NFKC also splits ligatures such as ﬁ. The zero-width joiner is kept so emoji stay whole.
  s = s.normalize('NFKC').replace(DECORATION_MARKS, '').replace(INVISIBLE, '')

  // Markdown emphasis and headings
  s = s
    .replace(/(\*\*|__|~~)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(^|[\s(])([*_])(?=\S)([^*_\n]*?\S)\2(?=[\s).,!?:;]|$)/gm, '$1$3')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')

  // Tidy spacing: single spaces within lines, at most one blank line between paragraphs
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t  -   　]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** For single-line fields such as a title or organization: everything on one line. */
export function toPlainLine(value: string | null | undefined): string {
  return toPlainText(value).replace(/\s*\n\s*/g, ' ')
}
