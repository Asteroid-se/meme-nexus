export function introSeenKey(slug: string) {
  return 'mn_seen_intro_' + slug
}

export function hasSeenIntro(slug: string): boolean {
  try {
    return localStorage.getItem(introSeenKey(slug)) === '1'
  } catch {
    return false
  }
}
