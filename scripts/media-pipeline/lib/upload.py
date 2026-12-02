"""Supabase'e yükleme (service role — yalnız bu bilgisayarda, .env.local)."""
import os
import secrets
import time
from pathlib import Path

BUCKET = "memes"
_client = None


def client():
    global _client
    if _client is None:
        from supabase import create_client

        _client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    return _client


def _put(path: str, file: Path, content_type: str) -> str:
    st = client().storage.from_(BUCKET)
    st.upload(path, file, {"content-type": content_type, "upsert": "true", "cache-control": "3600"})
    # aynı yola tekrar yüklenince CDN'deki eski kopya görünmesin
    return f"{st.get_public_url(path).rstrip('?')}?v={int(time.time())}"


def upload_meme(item: dict, files: dict[str, Path], fl: dict, note: str) -> None:
    """files: setup/reveal/poster (video) ya da image (resim). fl: is_active/needs_review."""
    mid = item["id"]
    st = client().storage.from_(BUCKET)
    row = {
        "name": item["answer"],
        "category": item["category"],
        "base_difficulty": item["difficulty"],
        "media_type": item["media_type"],
        "pipeline_note": note,
        **fl,
    }
    if item["media_type"] == "video":
        # Cevap klibinin adı tahmin edilemez olmalı (kurulum URL'sinden türetilmesin)
        old = [f"{mid}/{o['name']}" for o in st.list(mid) or [] if o["name"].startswith("reveal-")]
        row["video_url"] = _put(f"{mid}/setup.mp4", files["setup"], "video/mp4")
        row["reveal_url"] = _put(f"{mid}/reveal-{secrets.token_urlsafe(12)}.mp4", files["reveal"], "video/mp4")
        row["image_url"] = _put(f"{mid}/poster.webp", files["poster"], "image/webp")
        if old:
            st.remove(old)
    else:
        row["image_url"] = _put(f"{mid}/image.webp", files["image"], "image/webp")
        row["video_url"] = None
        row["reveal_url"] = None
    client().table("memes").upsert(row, on_conflict="name").execute()


def write_confusers(items: list[dict]) -> int:
    """Manifestte elle verilmiş karıştırıcılar (isimle eşlenir). Boşsa DB'deki varsayılan mantık yeter."""
    wanted = [(i["answer"], c) for i in items for c in i.get("confusers") or []]
    if not wanted:
        return 0
    names = sorted({n for pair in wanted for n in pair})
    rows = client().table("memes").select("id,name").in_("name", names).execute().data
    ids = {r["name"]: r["id"] for r in rows}
    n = 0
    for meme in {m for m, _ in wanted}:
        if meme not in ids:
            continue
        client().table("meme_confusers").delete().eq("meme_id", ids[meme]).execute()
        conf = [{"meme_id": ids[meme], "confuser_id": ids[c]} for m, c in wanted if m == meme and c in ids and c != meme]
        if conf:
            client().table("meme_confusers").insert(conf).execute()
            n += len(conf)
    return n
