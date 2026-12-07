/** a word or phrase in sentence case: its first letter a capital, the rest as written */
export function sentence(text?: string | null) {
  if (!text) return ''
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** a category as Sanity stores it ("mixed-media"), as people read it ("Mixed media") */
export function categoryLabel(category?: string | null) {
  return sentence(category?.replace(/-/g, ' '))
}

/** text from the studio's content in sentence case, with the studio's own name in capitals */
export function tidy(text?: string | null) {
  return sentence(text).replace(/\bstudio pilz\b/gi, 'Studio Pilz')
}

/** portable text (Sanity's rich text) as plain text */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function plainText(blocks?: any[]) {
  return (blocks ?? [])
    .filter((b) => b?._type === 'block')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((b) => (b.children ?? []).map((c: any) => c.text ?? '').join(''))
    .join(' ')
    .trim()
}
