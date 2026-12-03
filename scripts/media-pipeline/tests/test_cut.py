import subprocess

from lib.cut import MAX_BYTES, cut_ranges, encode, probe_duration


def test_cut_ranges():
    assert cut_ranges(10, 30, 5, 4, "line_start") == ((5, 10), (10, 14))
    assert cut_ranges(2, 30, 5, 4, "line_start") == ((0, 2), (2, 6))
    assert cut_ranges(28, 30, 5, 4, "line_start") == ((23, 28), (28, 30))


def test_cut_ranges_clamps_to_8s():
    assert cut_ranges(20, 30, 12, 10, "line_start") == ((12, 20), (20, 28))


def test_encode(tmp_path):
    src = tmp_path / "src.mp4"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=duration=10:size=1280x720:rate=30",
         "-f", "lavfi", "-i", "sine=duration=10", "-shortest", "-c:v", "libx264", "-c:a", "aac", str(src)],
        check=True,
    )
    out = encode(src, 3, 7, tmp_path / "clip.mp4")
    assert out.exists()
    assert abs(probe_duration(out) - 4) <= 0.2
    assert out.stat().st_size <= MAX_BYTES
