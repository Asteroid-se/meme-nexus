"""Türkçe metin normalizasyonu."""
import re
import unicodedata

_MOJIBAKE = re.compile(r"[ÃÄÅÂ][\x80-\xbfŒœŠšŸŽžƒˆ˜–-›€™]")


def fix_mojibake(s: str) -> str:
    """UTF-8 baytları cp1252/latin-1 sanılarak okunmuşsa ("gÃ¶r") geri çevirir."""
    if not _MOJIBAKE.search(s):
        return s
    for enc in ("cp1252", "latin-1"):
        try:
            return s.encode(enc).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            continue
    # Karışık: parça parça dene
    def one(m: re.Match) -> str:
        for enc in ("cp1252", "latin-1"):
            try:
                return m.group(0).encode(enc).decode("utf-8")
            except (UnicodeEncodeError, UnicodeDecodeError):
                pass
        return m.group(0)
    return _MOJIBAKE.sub(one, s)


def norm_tr(s: str) -> str:
    """Türkçe küçük harf, noktalama/emoji sil, boşluk sadeleştir."""
    s = unicodedata.normalize("NFC", fix_mojibake(s))
    s = s.replace("I", "ı").replace("İ", "i").lower()
    s = s.replace("i̇", "i")  # "İ".lower() artığı
    s = re.sub(r"[^\w\s]|_", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def coverage(query: str, text: str) -> float:
    """Sorgu kelimelerinin metinde geçen oranı (0–1)."""
    q = norm_tr(query).split()
    if not q:
        return 0.0
    t = set(norm_tr(text).split())
    return sum(1 for w in q if w in t) / len(q)
