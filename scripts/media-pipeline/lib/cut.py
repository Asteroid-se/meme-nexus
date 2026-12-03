"""Klip aralıkları ve ffmpeg ile kodlama."""
import json
import subprocess
from pathlib import Path

MAX_BYTES = 2 * 1024 * 1024
MAX_SECONDS = 8.0
BASE_CRF = 26


def cut_ranges(t: float, duration: float, setup_s: float, reveal_s: float, cut_on: str):
    """kurulum [t − setup, t] (en az 0), cevap [t, t + reveal] (video sonuyla sınırlı).
    cut_on yalnız t'nin nasıl seçildiğini anlatır; t'yi çağıran belirler. Her parça ≤ 8 sn."""
    setup_s = min(setup_s, MAX_SECONDS)
    reveal_s = min(reveal_s, MAX_SECONDS)
    t = min(max(t, 0), duration)
    return (max(0, t - setup_s), t), (t, min(duration, t + reveal_s))


def probe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout
    return float(json.loads(out)["format"]["duration"])


# kısa kenar ≤ 720 (dikey TikTok'larda da 720p)
_SCALE = "scale='if(gt(iw,ih),-2,min({m},iw))':'if(gt(iw,ih),min({m},ih),-2)'"


def encode(src: Path, a: float, b: float, out: Path) -> Path:
    """[a, b] aralığını H.264+AAC mp4 olarak keser. 2 MB'ı aşarsa CRF +4 ile tekrar (en çok 3 kez),
    yine aşarsa 480p'ye iner."""
    out.parent.mkdir(parents=True, exist_ok=True)
    tries = [(BASE_CRF + 4 * i, 720) for i in range(4)] + [(BASE_CRF + 12, 480)]
    for crf, m in tries:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", str(src), "-t", f"{b - a:.3f}",
             "-vf", _SCALE.format(m=m),
             "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf), "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", str(out)],
            check=True,
        )
        if out.stat().st_size <= MAX_BYTES:
            return out
    raise RuntimeError(f"{out.name} 2 MB altına inmedi")


def frame_webp(src: Path, t: float, out: Path, max_w: int = 720) -> Path:
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-ss", f"{max(t, 0):.3f}", "-i", str(src), "-frames:v", "1",
         "-vf", f"scale='min({max_w},iw)':-2", "-c:v", "libwebp", "-quality", "82", str(out)],
        check=True,
    )
    return out
