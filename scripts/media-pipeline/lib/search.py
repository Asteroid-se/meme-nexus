"""YouTube'da aday video arama ve seçme."""
from dataclasses import dataclass

from rapidfuzz import fuzz

from .text import coverage, norm_tr

MAX_DURATION = 180
FALLBACK_DURATION = 600  # ≤ 3 dk aday yoksa: uzun sahne videoları (confidence en fazla medium)
MIN_MATCH = 50


@dataclass
class Candidate:
    id: str
    url: str
    title: str
    channel: str
    duration: float | None
    score: float
    coverage: float


def rank_candidates(query: str, results: list[dict], max_duration: float = MAX_DURATION) -> list[Candidate]:
    """Süresi ≤ max_duration olan, başlık+kanalı sorguya token_set_ratio ≥ 50 olan adaylar; en iyiden kötüye
    (eşitlikte arama sırası korunur)."""
    q = norm_tr(query)
    out: list[Candidate] = []
    for r in results:
        d = r.get("duration")
        if d is None or d > max_duration:
            continue
        title, channel = r.get("title") or "", r.get("channel") or r.get("uploader") or ""
        sc = fuzz.token_set_ratio(q, norm_tr(f"{title} {channel}"))
        if sc < MIN_MATCH:
            continue
        vid = r.get("id") or ""
        url = r.get("webpage_url") or r.get("url") or f"https://www.youtube.com/watch?v={vid}"
        out.append(Candidate(vid, url, title, channel, d, sc,
                             coverage(query, f"{title} {channel} {r.get('description') or ''}")))
    return sorted(out, key=lambda c: -c.score)


def pick_candidate(query: str, results: list[dict], max_duration: float = MAX_DURATION) -> Candidate | None:
    """Süresi ≤ max_duration (varsayılan 180 sn) olanlar arasından başlık+kanalı sorguya en yakın olan."""
    ranked = rank_candidates(query, results, max_duration)
    return ranked[0] if ranked else None


def search(query: str, n: int = 8) -> list[dict]:
    from yt_dlp import YoutubeDL

    with YoutubeDL({"quiet": True, "no_warnings": True, "extract_flat": True, "skip_download": True}) as y:
        info = y.extract_info(f"ytsearch{n}:{query}", download=False)
    return [e for e in (info or {}).get("entries") or [] if e]
