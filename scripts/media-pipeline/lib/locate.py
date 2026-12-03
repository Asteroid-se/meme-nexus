"""Replik saniyesini altyazıda (vtt) ya da Whisper kelimelerinde bulur."""
import io
import re

import webvtt
from rapidfuzz import fuzz

from .text import fix_mojibake, norm_tr

Word = tuple[str, float, float]
Match = tuple[float, float, float]  # (t_start, t_end, skor)

MIN_SCORE = 70  # altı "bulunamadı"
GOOD = 88

_TS = re.compile(r"<(\d+):(\d\d):(\d\d)\.(\d{3})>")


def _sec(h: str, m: str, s: str, ms: str) -> float:
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def parse_vtt_words(vtt_text: str) -> list[Word]:
    """VTT'den kelime listesi. YouTube oto-altyazısındaki satır içi zaman damgaları
    (<00:00:01.500><c> para</c>) varsa onları, yoksa cue süresini kelimelere bölerek kullanır.
    Oto-altyazının tekrar eden "kayan" satırları atlanır."""
    vtt_text = fix_mojibake(vtt_text)
    captions = webvtt.from_buffer(io.StringIO(vtt_text)).captions
    words: list[Word] = []
    timed = any(_TS.search(c.raw_text) for c in captions)
    last_text = None
    for c in captions:
        start, end = c.start_in_seconds, c.end_in_seconds
        if timed:
            # yalnız zaman damgası içeren satır yeni kelimeleri taşır
            for line in c.raw_text.splitlines():
                if not _TS.search(line):
                    continue
                parts = _TS.split(line)
                # parts: [ilk_metin, h, m, s, ms, metin, h, m, s, ms, metin, ...]
                seg = [(start, parts[0])]
                for i in range(1, len(parts), 5):
                    seg.append((_sec(*parts[i:i + 4]), parts[i + 4]))
                for j, (t, txt) in enumerate(seg):
                    txt = norm_tr(re.sub(r"</?c[^>]*>", "", txt))
                    t_next = seg[j + 1][0] if j + 1 < len(seg) else end
                    toks = txt.split()
                    for k, w in enumerate(toks):
                        a = t + (t_next - t) * k / len(toks)
                        words.append((w, a, t + (t_next - t) * (k + 1) / len(toks)))
            continue
        text = norm_tr(c.text)
        if not text or text == last_text:
            continue
        last_text = text
        toks = text.split()
        span = max(end - start, 0.01)
        for k, w in enumerate(toks):
            words.append((w, start + span * k / len(toks), start + span * (k + 1) / len(toks)))
    return words


def find_line_in_words(words: list[Word], line: str) -> Match | None:
    """Kelime penceresi kaydırarak fuzz.ratio; pencere = line kelime sayısı ±1.
    En iyi skor ≥ 88 ise o eşiği geçen **ilk** pencere (replik tekrar ediyorsa ilk geçiş),
    değilse en iyi pencere döner."""
    target = norm_tr(line)
    n = len(target.split())
    if not n or not words:
        return None
    norm_words = [(norm_tr(w), a, b) for w, a, b in words]
    norm_words = [x for x in norm_words if x[0]]
    hits: list[tuple[float, float, float]] = []  # (skor, start, end) — başlangıç sırasıyla
    for i in range(len(norm_words)):
        best = None
        for size in (n - 1, n, n + 1):
            if size < 1 or i + size > len(norm_words):
                continue
            win = norm_words[i:i + size]
            sc = fuzz.ratio(target, " ".join(w for w, _, _ in win))
            if best is None or sc > best[0]:
                best = (sc, win[0][1], win[-1][2])
        if best:
            hits.append(best)
    if not hits:
        return None
    top = max(h[0] for h in hits)
    if top < MIN_SCORE:
        return None
    thr = GOOD if top >= GOOD else top - 0.01
    first = next(h for h in hits if h[0] >= thr)
    # ilk geçişle çakışan pencereler içinde en iyisi ("e öde yeğen" değil "öde yeğen")
    cluster = [h for h in hits if h[1] < first[2] and h[2] > first[1]]
    sc, a, b = max(cluster, key=lambda h: h[0])
    return (round(a, 3), round(b, 3), round(sc, 1))


def find_line_in_vtt(vtt_text: str, line: str) -> Match | None:
    return find_line_in_words(parse_vtt_words(vtt_text), line)
