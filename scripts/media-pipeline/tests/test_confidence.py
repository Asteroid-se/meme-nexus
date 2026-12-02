from lib.confidence import decide, flags


def test_high_needs_score_and_title():
    assert decide(media="video", cut_on="line_start", score=92, title_cov=0.8, override_t=False) == "high"
    assert decide(media="video", cut_on="line_start", score=92, title_cov=0.4, override_t=False) == "medium"
    assert decide(media="video", cut_on="line_start", score=80, title_cov=1.0, override_t=False) == "medium"
    assert decide(media="video", cut_on="line_start", score=70, title_cov=1.0, override_t=False) == "low"
    assert decide(media="video", cut_on="line_start", score=None, title_cov=1.0, override_t=False) == "low"


def test_visual_and_image_always_low_unless_override():
    assert decide(media="video", cut_on="visual", score=None, title_cov=1.0, override_t=False) == "low"
    assert decide(media="image", cut_on="line_start", score=None, title_cov=1.0, override_t=False) == "low"
    assert decide(media="video", cut_on="visual", score=None, title_cov=0.0, override_t=True) == "high"
    # resim memeler override olsa da incelenir
    assert decide(media="image", cut_on="line_start", score=None, title_cov=1.0, override_t=True) == "low"


def test_flags():
    assert flags("high", hold_inactive=False) == {"is_active": True, "needs_review": False}
    assert flags("medium", hold_inactive=False) == {"is_active": False, "needs_review": True}
    assert flags("high", hold_inactive=True) == {"is_active": False, "needs_review": False}
