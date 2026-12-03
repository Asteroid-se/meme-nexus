const KEY = 'meme-nexus:stale-chunk-reload'
const MIN_GAP_MS = 30_000

/**
 * Yeni yayından sonra açık kalan sekme eski bir JS parçasını (ör. AdminApp-<eski>.js) isterse
 * dosya artık yoktur. Sayfayı bir kez yenilemek yeni sürümü getirir. 30 sn içinde ikinci kez
 * yenilemez: dosya gerçekten bozuksa sonsuz döngüye girmeyiz, hata ekranı görünür.
 */
export function shouldReloadForStaleChunk(storage: Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  let last: number
  try {
    last = Number(storage.getItem(KEY) ?? 0) || 0
  } catch {
    return false
  }
  if (now - last < MIN_GAP_MS) return false
  try {
    storage.setItem(KEY, String(now))
  } catch {
    return false // kaydedemiyorsak döngü riskine girme
  }
  return true
}
