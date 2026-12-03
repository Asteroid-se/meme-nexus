"""Güven seviyesi → aktiflik. Planın "en önemli kural"ı."""


def decide(*, media: str, cut_on: str, score: float | None, title_cov: float, override_t: bool) -> str:
    if media == "image":
        return "low"
    if override_t:
        return "high"  # saniyeyi Mustafa doğruladı
    if cut_on == "visual" or score is None or score < 75:
        return "low"
    if score >= 88 and title_cov >= 0.6:
        return "high"
    return "medium"


def flags(confidence: str, *, hold_inactive: bool) -> dict:
    review = confidence != "high"
    return {"is_active": not review and not hold_inactive, "needs_review": review}
