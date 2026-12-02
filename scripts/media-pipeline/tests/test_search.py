from lib.search import pick_candidate

RESULTS = [
    {"id": "comp", "title": "Aykut Elmas en iyi Vine'lar bana para ver derleme", "channel": "Vine TR", "duration": 2700},
    {"id": "good", "title": "Aykut Elmas - Bana Para Ver!", "channel": "aykut", "duration": 20},
    {"id": "other", "title": "kedi videoları", "channel": "x", "duration": 30},
]


def test_picks_short_matching_video():
    c = pick_candidate("aykut elmas bana para ver vine", RESULTS)
    assert c and c.id == "good"


def test_none_when_nothing_suitable():
    assert pick_candidate("aykut elmas bana para ver", [RESULTS[0]]) is None
    assert pick_candidate("aykut elmas bana para ver", [RESULTS[2]]) is None
    assert pick_candidate("x", []) is None


def test_fallback_duration_allows_longer_scene():
    scene = {"id": "scene", "title": "Ramiz Dayı Ezel'den borcunu istiyor", "channel": "Ezel", "duration": 228}
    assert pick_candidate("ramiz dayı öde yeğen", [scene]) is None
    c = pick_candidate("ramiz dayı öde yeğen", [scene], max_duration=600)
    assert c and c.id == "scene"
