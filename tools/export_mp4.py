"""Xuất clip 15 giây của index.html ra file MP4 (H.264, 30 fps).

Cách dùng (từ thư mục gốc repo):
    python alma-skin-clip/tools/export_mp4.py            # xuất cả 16:9 và 9:16
    python alma-skin-clip/tools/export_mp4.py 16x9       # chỉ bản ngang
    python alma-skin-clip/tools/export_mp4.py --music-only             # chỉ ghép lại nhạc (nhanh)
    python alma-skin-clip/tools/export_mp4.py --music-only --music bai-hat.mp3   # dùng nhạc riêng

Nhạc mặc định: audio/alma-theme.wav (tạo bằng tools/compose_music.py).

Cần: Playwright cho Python (dùng trình duyệt Edge có sẵn) và ffmpeg trong PATH.
Trang được mở với ?render: JS dựng đúng từng khung hình theo thời gian,
script chụp lại rồi đưa thẳng vào ffmpeg, không ghi file ảnh tạm.
"""
import pathlib
import shutil
import subprocess
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / "index.html").as_uri() + "?render"
OUT_DIR = ROOT / "export"
FPS = 30
DURATION = 15.0
DEFAULT_MUSIC = ROOT / "audio" / "alma-theme.wav"  # tạo bằng tools/compose_music.py

# name: (css width, css height, device scale) -> output pixels = css * scale
FORMATS = {
    "16x9": (1920, 1080, 1),
    "9x16": (540, 960, 2),  # 1080x1920, dùng bố cục mobile của trang
}


def export(fmt: str, browser) -> pathlib.Path:
    w, h, scale = FORMATS[fmt]
    out = OUT_DIR / f"alma-skin-15s-{fmt}.mp4"
    page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=scale)
    page.goto(PAGE, wait_until="networkidle")
    # the GSAP timeline is built after fonts load (SplitText needs them)
    page.wait_for_function("typeof window.__renderFrame === 'function'", timeout=15000)
    # warm-up: show every scene once so all background photos are decoded
    for t in (0.5, 3.5, 6, 8.5, 11, 13.5):
        page.evaluate(f"window.__renderFrame({t})")
        page.wait_for_timeout(400)
    page.wait_for_load_state("networkidle")

    fade_out = DURATION - 0.5
    ffmpeg = subprocess.Popen(
        [
            shutil.which("ffmpeg") or "ffmpeg", "-y", "-loglevel", "error",
            "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
            "-vf", f"fade=t=in:st=0:d=0.3,fade=t=out:st={fade_out}:d=0.5,format=yuv420p",
            "-c:v", "libx264", "-preset", "slow", "-crf", "18",
            "-movflags", "+faststart", str(out),
        ],
        stdin=subprocess.PIPE,
    )
    total = int(DURATION * FPS)
    for i in range(total):
        page.evaluate(f"window.__renderFrame({i / FPS})")
        ffmpeg.stdin.write(page.screenshot(type="jpeg", quality=95))
        if i % FPS == 0:
            print(f"  {fmt}: {i // FPS:02d}s / {int(DURATION)}s", flush=True)
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit(f"ffmpeg lỗi khi xuất {fmt}")
    page.close()
    return out


def add_music(video: pathlib.Path, music: pathlib.Path) -> None:
    """Ghép nhạc vào video: giữ nguyên hình (copy), thay toàn bộ âm thanh cũ.
    Nhạc được cắt đúng 15s, fade in/out, chuẩn hóa -16 LUFS (chuẩn mạng xã hội)."""
    tmp = video.with_suffix(".tmp.mp4")
    subprocess.run(
        [
            shutil.which("ffmpeg") or "ffmpeg", "-y", "-loglevel", "error",
            "-i", str(video), "-i", str(music),
            "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
            "-af", f"afade=t=in:st=0:d=0.2,afade=t=out:st={DURATION - 1.2}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            "-t", str(DURATION), "-movflags", "+faststart", str(tmp),
        ],
        check=True,
    )
    tmp.replace(video)


def main() -> None:
    args = sys.argv[1:]
    music_only = "--music-only" in args          # chỉ ghép lại nhạc, không dựng lại hình
    music = DEFAULT_MUSIC
    if "--music" in args:                         # dùng file nhạc riêng: --music path/to/song.mp3
        music = pathlib.Path(args[args.index("--music") + 1]).resolve()
    wanted = [a for a in args if a in FORMATS] or list(FORMATS)
    OUT_DIR.mkdir(exist_ok=True)

    if not music_only:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge")
            for fmt in wanted:
                print(f"Đang xuất {fmt} ...", flush=True)
                export(fmt, browser)
            browser.close()

    for fmt in wanted:
        path = OUT_DIR / f"alma-skin-15s-{fmt}.mp4"
        if music.exists():
            add_music(path, music)
            print(f"  + nhạc: {music.name}")
        else:
            print(f"  (không có nhạc: {music} – chạy tools/compose_music.py để tạo)")
        print(f"  -> {path} ({path.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
