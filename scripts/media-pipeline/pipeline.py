#!/usr/bin/env python3
"""Meme Nexus medya hattı — docs/superpowers/plans/2026-12-03-meme-nexus-v2-medya-hatti-ek.md

  python scripts/media-pipeline/pipeline.py run [--only id1,id2] [--dry-run]
  python scripts/media-pipeline/pipeline.py report

Yalnız Mustafa'nın bilgisayarında çalışır; uygulamanın parçası değildir.
"""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_VENV = HERE / ".venv"
# `python pipeline.py` sistem Python'uyla çağrılırsa kendi sanal ortamına geç
if (_VENV / "bin" / "python").exists() and Path(sys.prefix).resolve() != _VENV.resolve():
    os.execv(str(_VENV / "bin" / "python"), [str(_VENV / "bin" / "python"), *sys.argv])

import argparse  # noqa: E402
import json  # noqa: E402
import traceback  # noqa: E402
from datetime import datetime  # noqa: E402

sys.path.insert(0, str(HERE))
from lib.confidence import decide, flags  # noqa: E402
from lib.cut import MAX_SECONDS, cut_ranges, encode, frame_webp, probe_duration  # noqa: E402
from lib.locate import GOOD, find_line_in_vtt, find_line_in_words  # noqa: E402
from lib.search import FALLBACK_DURATION, Candidate, rank_candidates, search  # noqa: E402
from lib.text import coverage  # noqa: E402

CACHE = HERE / "cache"
OUT = HERE / "out"
RESULTS = OUT / "results.json"
REPO = HERE.parent.parent


def log(*a):
    print(*a, flush=True)


# ─── ortam ────────────────────────────────────────────────────
def load_env() -> bool:
    """SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. Anahtar yoksa False (yükleme yapılamaz)."""
    try:
        from dotenv import load_dotenv

        load_dotenv(HERE / ".env.local")
    except ImportError:
        pass
    if not os.environ.get("SUPABASE_URL"):
        env = REPO / ".env"
        if env.exists():
            for ln in env.read_text().splitlines():
                if ln.startswith("VITE_SUPABASE_URL="):
                    os.environ["SUPABASE_URL"] = ln.split("=", 1)[1].strip()
    return bool(os.environ.get("SUPABASE_URL") and os.environ.get("SUPABASE_SERVICE_ROLE_KEY"))


# ─── indirme ──────────────────────────────────────────────────
def fetch_info(url: str) -> dict:
    from yt_dlp import YoutubeDL

    with YoutubeDL({"quiet": True, "no_warnings": True, "skip_download": True}) as y:
        return y.extract_info(url, download=False)


def download(cand: Candidate) -> tuple[Path, str | None, dict]:
    """Video (≤720p mp4) + tr altyazı (varsa). Önbellekte varsa tekrar indirmez."""
    d = CACHE / cand.id
    d.mkdir(parents=True, exist_ok=True)
    video = d / "video.mp4"
    info_p = d / "info.json"
    if not video.exists():
        from yt_dlp import YoutubeDL

        opts = {
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "outtmpl": str(d / "video.%(ext)s"),
            "format": "bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720]/b",
            "merge_output_format": "mp4",
            "writesubtitles": True,
            "writeautomaticsub": True,
            "subtitleslangs": ["tr", "tr-orig"],
            "subtitlesformat": "vtt",
            "noplaylist": True,
            "js_runtimes": {"node": {}},
        }
        from yt_dlp.utils import DownloadError

        try:
            with YoutubeDL(opts) as y:
                info = y.extract_info(cand.url, download=True)
        except DownloadError as e:
            if "subtitle" not in str(e).lower():
                raise
            # altyazı hız sınırına takıldı (429): altyazısız indir, replik Whisper'la bulunur
            opts.update(writesubtitles=False, writeautomaticsub=False)
            with YoutubeDL(opts) as y:
                info = y.extract_info(cand.url, download=True)
        info_p.write_text(json.dumps({k: info.get(k) for k in ("id", "title", "description", "channel", "duration", "webpage_url")}, ensure_ascii=False))
    info = json.loads(info_p.read_text()) if info_p.exists() else {}
    subs = sorted(d.glob("video.tr*.vtt"))
    vtt = subs[0].read_text(encoding="utf-8", errors="replace") if subs else None
    return video, vtt, info


_whisper = None


def whisper_words(video: Path) -> list[tuple[str, float, float]]:
    cache = video.parent / "words.json"
    if cache.exists():
        return [tuple(w) for w in json.loads(cache.read_text())]
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel

        log("   (Whisper 'small' modeli yükleniyor…)")
        _whisper = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    # Sesi ffmpeg ile çöz (faster-whisper'ın PyAV yolu yeni PyAV ile uyumsuz)
    import subprocess

    import numpy as np

    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    segments, _ = _whisper.transcribe(audio, language="tr", word_timestamps=True)
    words = [(w.word.strip(), round(w.start, 3), round(w.end, 3)) for s in segments for w in (s.words or [])]
    cache.write_text(json.dumps(words, ensure_ascii=False))
    return words


def locate(video: Path, vtt: str | None, line: str):
    """Önce altyazı; yoksa ya da skor < 88 ise Whisper. Daha iyi olanı döner."""
    m = find_line_in_vtt(vtt, line) if vtt else None
    method = "vtt" if m else None
    if not m or m[2] < GOOD:
        w = find_line_in_words(whisper_words(video), line)
        if w and (not m or w[2] > m[2]):
            m, method = w, "whisper"
    return m, method


# ─── tek meme ─────────────────────────────────────────────────
def process(item: dict, ov: dict, defaults: dict) -> dict:
    mid = item["id"]
    r: dict = {"id": mid, "answer": item["answer"], "media_type": item["media_type"], "reasons": [],
               "hold_inactive": bool(item.get("hold_inactive"))}
    if ov.get("skip"):
        return {**r, "status": "manual", "reasons": ["overrides: skip"]}
    if item.get("needs_manual") and not ov.get("url"):
        return {**r, "status": "manual", "reasons": [item.get("note") or "needs_manual"]}

    has_t = ov.get("t") is not None
    cut_on = item.get("cut_on") or "line_start"
    wants_line = item["media_type"] == "video" and bool(item.get("line")) and cut_on != "visual" and not has_t

    # 1) aday videolar: önce ≤ 3 dk, yoksa ≤ 10 dk (uzun → en fazla medium)
    if ov.get("url"):
        info = fetch_info(ov["url"])
        cands = [(Candidate(info["id"], info.get("webpage_url") or ov["url"], info.get("title") or "",
                            info.get("channel") or "", info.get("duration"), 100, 1.0), False)]
        r["source_pick"] = "override"
    else:
        found = search(item["query"])
        short = rank_candidates(item["query"], found)
        seen = {c.id for c in short}
        longer = [c for c in rank_candidates(item["query"], found, FALLBACK_DURATION) if c.id not in seen]
        cands = [(c, False) for c in short] + [(c, True) for c in longer]
        if not cands:
            return {**r, "status": "manual", "reasons": ["aday video bulunamadı (≤ 10 dk, başlık eşleşmesi)"]}
        r["source_pick"] = "search"

    # 2) replikli memelerde ilk 3 adayı dene: repliği ≥ 88 bulan ilk video kazanır, yoksa en iyi skor
    best = None
    tried = 0
    for cand, is_long in cands[:3] if wants_line else cands[:1]:
        try:
            video, vtt, info = download(cand)
        except Exception as e:  # noqa: BLE001
            r["reasons"].append(f"indirilemedi: {cand.url} ({type(e).__name__}: {str(e).splitlines()[0][-80:]})")
            continue
        tried += 1
        m, method = locate(video, vtt, item["line"]) if wants_line else (None, None)
        sc = m[2] if m else -1
        if best is None or sc > best[0]:
            best = (sc, cand, is_long, video, vtt, info, m, method)
        if sc >= GOOD:
            break
    if best is None:
        return {**r, "status": "manual"}
    _, cand, is_long, video, vtt, info, m, method = best
    r.update(url=cand.url, title=cand.title, candidates_tried=tried)
    if is_long:
        r["long_video"] = True
        r["reasons"].append(f"≤ 3 dk aday yok; {round(cand.duration)} sn'lik video seçildi")

    dur = probe_duration(video)
    title_cov = coverage(item["query"], f"{info.get('title') or cand.title} {info.get('channel') or ''} {info.get('description') or ''}")
    r["title_cov"] = round(title_cov, 2)
    out = OUT / mid
    out.mkdir(parents=True, exist_ok=True)

    # 3) resim memeler: tek kare
    if item["media_type"] == "image":
        t = float(ov["t"]) if has_t else round(dur * 0.3, 2)
        files = {"image": frame_webp(video, t, out / "image.webp")}
        r.update(t=t, score=None, method="override" if has_t else "kare %30")
        r["reasons"].append("resim: videodan alınan kare — gözle kontrol et" + (f" ({item['note']})" if item.get("note") else ""))
    else:
        # 4) replik saniyesi
        score = None
        if has_t:
            t, method = float(ov["t"]), "override"
        elif wants_line:
            if m:
                score = m[2]
                t = m[1] if cut_on == "line_end" else m[0]
            else:
                t = round(dur * 0.5, 2)
                method = "bulunamadı → %50"
                r["reasons"].append(f"replik bulunamadı: “{item['line']}” ({tried} video denendi; altyazı + Whisper)")
        else:
            t = round(dur * 0.5, 2)
            method = "visual → %50"
            r["reasons"].append("replik yok (görsel kesme): saniyeyi gözle seç" + (f" — {item['note']}" if item.get("note") else ""))
        setup_s = item.get("setup_seconds") or defaults["setup_seconds"]
        if setup_s > MAX_SECONDS:
            r["reasons"].append(f"setup_seconds {setup_s} → 8'e kırpıldı")
        (a, b), (c, e) = cut_ranges(t, dur, setup_s, defaults["reveal_seconds"], cut_on)
        if b - a < 1.5:
            r["short_setup"] = True
            r["reasons"].append(f"kurulum çok kısa ({b - a:.1f} sn): replik videonun başında")
        if e - c < 1.0:
            raise RuntimeError(f"cevap klibi çok kısa ({e - c:.1f} sn)")
        files = {
            "setup": encode(video, a, b, out / "setup.mp4"),
            "reveal": encode(video, c, e, out / "reveal.mp4"),
            "poster": frame_webp(video, a, out / "poster.webp"),  # posteri kurulum başından al
        }
        r.update(t=round(t, 2), score=score, method=method, setup=[round(a, 2), round(b, 2)], reveal=[round(c, 2), round(e, 2)])
        if score is not None and score < GOOD:
            r["reasons"].append(f"eşleşme skoru {score} (< 88)")
        if title_cov < 0.6 and not has_t:
            r["reasons"].append(f"başlık sorgunun %{round(title_cov * 100)}'ini içeriyor (< %60)")

    conf = decide(media=item["media_type"], cut_on=item.get("cut_on") or "line_start", score=r.get("score"),
                  title_cov=title_cov, override_t=has_t)
    if (r.get("long_video") or r.get("short_setup")) and conf == "high":
        conf = "medium"  # uzun videodan seçim: gözle doğrulansın
    fl = flags(conf, hold_inactive=r["hold_inactive"])
    if r["hold_inactive"]:
        r["reasons"].append("hold_inactive: " + (item.get("note") or "onay bekliyor"))
    note = f"{cand.url} · t={r['t']} · skor={r.get('score') if r.get('score') is not None else '–'} · {r['method']}"
    r.update(status="ok", confidence=conf, flags=fl, note=note, files={k: str(v) for k, v in files.items()})
    return r


# ─── rapor ────────────────────────────────────────────────────
def write_report(results: dict, manifest: dict) -> Path:
    order = [m["id"] for m in manifest["memes"]]
    rs = [results[i] for i in order if i in results]
    high = [r for r in rs if r.get("status") == "ok" and r.get("confidence") == "high"]
    review = [r for r in rs if r.get("status") == "ok" and r.get("confidence") != "high"]
    manual = [r for r in rs if r.get("status") != "ok"]
    held = [r for r in high if r.get("hold_inactive")]
    meta = results.get("_meta", {})
    total = len(manifest["memes"])
    L = [
        "# Medya hattı raporu",
        "",
        f"**{len(high)}/{total} hazır, {len(review)} incelenecek, {len(manual)} elle**"
        + (f" · {total - len(rs)} işlenmedi" if total - len(rs) else ""),
        "",
        f"Son çalıştırma: {meta.get('at', '?')} · {'yüklendi (Supabase)' if meta.get('uploaded') else '**yükleme YOK** — ' + meta.get('why_not', 'dry-run') + '; dosyalar `out/` altında'}",
        "",
        f"## ✅ Hazır ({len(high)})",
        "",
    ]
    for r in high:
        L.append(f"- `{r['id']}` — {r['answer']} · t={r['t']} · {r['method']}" + (" · **aktif değil (hold_inactive)**" if r in held else ""))
    L += ["", f"## ⚠️ İncele ({len(review)})", "", "| id | link | t | skor | neden |", "|---|---|---|---|---|"]
    for r in review:
        why = "; ".join(r["reasons"]) or r.get("confidence", "")
        L.append(f"| `{r['id']}` | [{(r.get('title') or 'video')[:40].replace('|', '/')}]({r.get('url')}) | {r.get('t')} | {r.get('score') if r.get('score') is not None else '–'} | {why.replace('|', '/')} |")
    L += ["", f"## ✋ Elle ({len(manual)})", ""]
    for r in manual:
        L.append(f"- `{r['id']}` — {r['answer']}: {'; '.join(r['reasons'])}")
    L += ["", "Düzeltme: Claude Code'a “`<id>` için şu link, 0:12” de → `overrides.json` → `pipeline.py run --only <id>`.", ""]
    OUT.mkdir(exist_ok=True)
    p = OUT / "report.md"
    p.write_text("\n".join(L), encoding="utf-8")
    return p


# ─── CLI ──────────────────────────────────────────────────────
def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("run")
    run.add_argument("--only", default="")
    run.add_argument("--dry-run", action="store_true")
    sub.add_parser("report")
    args = ap.parse_args()

    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    results = json.loads(RESULTS.read_text(encoding="utf-8")) if RESULTS.exists() else {}

    if args.cmd == "report":
        log(write_report(results, manifest).read_text(encoding="utf-8"))
        return 0

    overrides = json.loads((HERE / "overrides.json").read_text(encoding="utf-8") or "{}")
    ids = {m["id"] for m in manifest["memes"]}
    if unknown := set(overrides) - ids:
        log(f"Uyarı: overrides.json'da manifestte olmayan id'ler: {', '.join(sorted(unknown))}")
    only = [s.strip() for s in args.only.split(",") if s.strip()]
    if bad := [i for i in only if i not in ids]:
        log(f"Bilinmeyen id: {', '.join(bad)}")
        return 2
    items = [m for m in manifest["memes"] if not only or m["id"] in only]

    can_upload = load_env()
    upload = can_upload and not args.dry_run
    why_not = "--dry-run" if args.dry_run else "SUPABASE_SERVICE_ROLE_KEY yok (scripts/media-pipeline/.env.local)"
    if not upload:
        log(f"Yükleme kapalı: {why_not}")

    for n, item in enumerate(items, 1):
        log(f"[{n}/{len(items)}] {item['id']}")
        try:
            r = process(item, overrides.get(item["id"], {}), manifest["defaults"])
            if r["status"] == "ok" and upload:
                from lib.upload import upload_meme

                upload_meme(item, {k: Path(v) for k, v in r["files"].items()}, r["flags"], r["note"])
                r["uploaded"] = True
        except Exception as e:  # ağ hatası vb.: bu meme elle listesine, hat devam eder
            r = {"id": item["id"], "answer": item["answer"], "media_type": item["media_type"], "status": "error",
                 "reasons": [f"hata: {type(e).__name__}: {str(e).splitlines()[0][:200] if str(e) else ''}"]}
            (OUT / "errors.log").parent.mkdir(exist_ok=True)
            with open(OUT / "errors.log", "a", encoding="utf-8") as f:
                f.write(f"--- {item['id']} {datetime.now().isoformat()}\n{traceback.format_exc()}\n")
        log(f"   → {r['status']} {r.get('confidence', '')} {r.get('method', '') or ''} {'; '.join(r['reasons'])[:140]}")
        results[item["id"]] = r
        results["_meta"] = {"at": datetime.now().strftime("%Y-%m-%d %H:%M"), "uploaded": upload, "why_not": why_not}
        OUT.mkdir(exist_ok=True)
        RESULTS.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")

    if upload:
        from lib.upload import write_confusers

        write_confusers(manifest["memes"])
    log("")
    log(write_report(results, manifest).read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
