export function plural(n: number, forms: [one: string, few: string, many: string]): string {
  const a = n % 10
  const b = n % 100
  if (a === 1 && b !== 11) return forms[0]
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return forms[1]
  return forms[2]
}

export const pluralEntries = (n: number) => `${n} ${plural(n, ['запись', 'записи', 'записей'])}`
export const pluralDays = (n: number) => `${n} ${plural(n, ['день', 'дня', 'дней'])}`

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const TAG_RE = /^[a-zа-яё0-9_-]{1,30}$/

/** Разбивает строку на части до/внутри/после первого вхождения запроса. */
export function splitMatch(text: string, query: string): [string, string, string] {
  const q = query.trim().toLowerCase()
  if (!q) return [text, '', '']
  const i = text.toLowerCase().indexOf(q)
  if (i < 0) return [text, '', '']
  return [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)]
}
