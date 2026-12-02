from pathlib import Path

from lib.locate import find_line_in_vtt, find_line_in_words, parse_vtt_words
from lib.text import norm_tr

FIX = Path(__file__).parent / "fixtures"
SAMPLE_VTT = (FIX / "sample.tr.vtt").read_text(encoding="utf-8")
GARBLED_VTT = (FIX / "garbled.tr.vtt").read_text(encoding="utf-8")


def test_norm_tr():
    assert norm_tr("Çimenlere GİRME!!") == "çimenlere girme"
    assert norm_tr("IŞIK") == "ışık"
    assert norm_tr("  Öde   yeğen 😂 ") == "öde yeğen"
    assert norm_tr("gÃ¶r") == "gör"


def test_find_line_in_vtt():
    r = find_line_in_vtt(SAMPLE_VTT, "öde yeğen")
    assert r and abs(r[0] - 6.2) < 0.3 and r[2] >= 88


def test_find_line_in_vtt_missing():
    assert find_line_in_vtt(SAMPLE_VTT, "hiç geçmeyen cümle") is None


def test_garbled_vtt_same_result():
    assert find_line_in_vtt(GARBLED_VTT, "öde yeğen") == find_line_in_vtt(SAMPLE_VTT, "öde yeğen")


def test_first_occurrence_wins():
    r = find_line_in_vtt(SAMPLE_VTT, "çimenlere girme")
    assert r and abs(r[0] - 10.0) < 0.01


def test_find_line_in_words():
    words = [("e", 5.0, 5.2), ("e", 5.2, 5.4), ("öde", 6.2, 6.5), ("yeğen", 6.5, 6.9)]
    r = find_line_in_words(words, "öde yeğen")
    assert abs(r[0] - 6.2) < 0.01 and abs(r[1] - 6.9) < 0.01 and r[2] >= 88


def test_find_line_in_words_first_of_repeats():
    words = [(w, float(i), i + 0.5) for i, w in enumerate("çimenlere girme çimenlere girme çimenlere girme".split())]
    assert find_line_in_words(words, "çimenlere girme")[0] == 0.0


def test_youtube_auto_subs_inline_timestamps():
    vtt = """WEBVTT

00:00:01.000 --> 00:00:03.000 align:start position:0%
 
bana<00:00:01.500><c> para</c><00:00:02.100><c> ver</c>

00:00:03.000 --> 00:00:03.010 align:start position:0%
bana para ver
 
"""
    words = parse_vtt_words(vtt)
    assert [w for w, _, _ in words] == ["bana", "para", "ver"]
    r = find_line_in_vtt(vtt, "para ver")
    assert r and abs(r[0] - 1.5) < 0.01
