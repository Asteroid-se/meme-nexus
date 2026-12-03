// İsim yardımcıları. Saklanan değerlerin kaynağı SQL'deki normalize_name / short_name;
// buradakiler görüntüleme ve doğrulama içindir ve aynı kuralları izler.

const TR = 'tr'

export function normalizeName(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLocaleLowerCase(TR)
}

function capWord(w: string): string {
  if (!w) return w
  return w
    .split('-')
    .map((p) => p.charAt(0).toLocaleUpperCase(TR) + p.slice(1))
    .join('-')
}

export function titleCaseTr(s: string): string {
  return normalizeName(s).split(' ').map(capWord).join(' ')
}

export function shortName(full: string): string {
  const words = titleCaseTr(full).split(' ').filter(Boolean)
  if (words.length < 2) return words.join(' ')
  const last = words[words.length - 1]
  return [...words.slice(0, -1), last.charAt(0) + '.'].join(' ')
}

const WORD = /^\p{L}[\p{L}-]*\p{L}$/u

export function isValidFullName(s: string): boolean {
  const n = s.trim().replace(/\s+/g, ' ')
  if (n.length > 60) return false
  const words = n.split(' ').filter(Boolean)
  return words.length >= 2 && words.every((w) => WORD.test(w))
}

const BACK = 'aıou'
const FRONT = 'eiöü'
const VOWELS = BACK + FRONT

export function possessive(name: string): string {
  const n = name.trim()
  const lower = n.toLocaleLowerCase(TR)
  let last = ''
  for (let i = lower.length - 1; i >= 0; i--) {
    if (VOWELS.includes(lower[i])) { last = lower[i]; break }
  }
  const suffixVowel = ({ a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' } as Record<string, string>)[last] ?? 'i'
  const endsWithVowel = VOWELS.includes(lower[lower.length - 1] ?? '')
  return `${n}'${endsWithVowel ? 'n' : ''}${suffixVowel}n`
}
