"""Pack index.html into ONE self-contained HTML file (offline, sendable to a phone).

Inlines style.css + xmas.css, every script (GSAP, three.js logo bundle,
clip.js, xmas.js), the Christmas music (MP3 as a data URI), the
Google Fonts actually used (latin, latin-ext, vietnamese subsets as base64
woff2) and every Unsplash photo (base64 JPEG, each photo stored once as a CSS
custom property and referenced with var()).

    python alma-skin-clip/tools/build_single_html.py
      -> alma-skin-clip/export/alma-skin.html

Downloads are cached in alma-skin-clip/build-cache/.
"""
import base64, hashlib, re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "build-cache"
OUT = ROOT / "export" / "alma-skin.html"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")  # modern UA → Google serves woff2
PHOTO_WIDTH, PHOTO_QUALITY = 1400, 72
KEEP_SUBSETS = {"latin", "latin-ext", "vietnamese"}


def fetch(url: str) -> bytes:
    CACHE.mkdir(exist_ok=True)
    f = CACHE / hashlib.sha1(url.encode()).hexdigest()
    if not f.exists():
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            f.write_bytes(r.read())
    return f.read_bytes()


def b64(data: bytes, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(data).decode()


def inline_fonts(css_url: str) -> str:
    css = fetch(css_url).decode()
    # "/* subset */ @font-face {...}" blocks
    blocks = re.findall(r"/\*\s*([\w-]+)\s*\*/\s*(@font-face\s*{[^}]*})", css)
    merged = {}  # Montserrat is variable: same file for every weight → merge into a weight range
    for subset, block in blocks:
        if subset not in KEEP_SUBSETS:
            continue
        get = lambda k: re.search(rf"{k}:\s*([^;]+);", block).group(1).strip()
        src_url = re.search(r"url\((https://[^)]+)\)", block).group(1)
        key = (get("font-family"), get("font-style"), src_url, get("unicode-range"))
        w = int(get("font-weight"))
        lo, hi = merged.get(key, (w, w))
        merged[key] = (min(lo, w), max(hi, w))
    out = []
    for (family, style, src_url, urange), (lo, hi) in merged.items():
        weight = str(lo) if lo == hi else f"{lo} {hi}"
        data = b64(fetch(src_url), "font/woff2")
        out.append(f"@font-face{{font-family:{family};font-style:{style};font-weight:{weight};"
                   f"font-display:swap;src:url({data}) format('woff2');unicode-range:{urange}}}")
    return "\n".join(out)


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8-sig")  # strip BOM: mid-file it breaks selectors

    # 1. drop preconnect hints (nothing left to connect to)
    html = re.sub(r'\s*<link rel="preconnect"[^>]*>', "", html)

    # 2. Google Fonts → inline @font-face
    m = re.search(r'<link href="(https://fonts\.googleapis\.com/css2[^"]+)" rel="stylesheet">', html)
    font_css = inline_fonts(m.group(1).replace("&amp;", "&"))
    html = html.replace(m.group(0), "")

    # 3. photos → one custom property per photo, referenced with var()
    photo_vars = {}
    def photo(mm):
        pid = mm.group(1)
        if pid not in photo_vars:
            url = f"https://images.unsplash.com/{pid}?auto=format&fit=crop&w={PHOTO_WIDTH}&q={PHOTO_QUALITY}&fm=jpg"
            photo_vars[pid] = b64(fetch(url), "image/jpeg")
            print(f"  photo {pid}: {len(photo_vars[pid]) // 1024} KB")
        return f"--img:var(--{pid})"
    html = re.sub(r"--img:url\('https://images\.unsplash\.com/(photo-[\w-]+)\?[^']*'\)", photo, html)
    if "images.unsplash.com/photo" in html:
        sys.exit("an Unsplash photo was not inlined")
    photo_css = ":root{\n" + "\n".join(f"--{k}:url({v});" for k, v in photo_vars.items()) + "\n}"

    # 4. local stylesheets (style.css, xmas.css …); fonts + photos go in front of the first one
    first = [True]
    def stylesheet(mm):
        css = (ROOT / mm.group(1)).read_text(encoding="utf-8-sig")  # strip BOM: mid-file it breaks selectors
        head = f"{font_css}\n{photo_css}\n" if first[0] else ""
        first[0] = False
        return f"<style>/* {mm.group(1)} */\n{head}{css}\n</style>"
    html = re.sub(r'<link rel="stylesheet" href="(?!https?:)([^"]+)">', stylesheet, html)

    # 4b. local audio → data URI (MP3)
    def audio(mm):
        f = ROOT / mm.group(1)
        print(f"  audio {mm.group(1)}: {f.stat().st_size // 1024} KB")
        return f'src="{b64(f.read_bytes(), "audio/mpeg")}"'
    html = re.sub(r'src="(audio/[^"]+\.mp3)"', audio, html)

    # 5. scripts: inline in the same order at the end of <body> (same effect as defer)
    scripts = []
    def script(mm):
        code = (ROOT / mm.group(1)).read_text(encoding="utf-8-sig")  # strip BOM: mid-file it breaks selectors
        scripts.append(f"<script>/* {mm.group(1)} */\n{code.replace('</script', '<\\/script')}\n</script>")
        return ""
    html = re.sub(r'<script src="([^"]+)" defer></script>\n?', script, html)
    html = re.sub(r"\s*<!-- (GSAP 3\.15|three\.js r186|Mùa lễ hội \()[^>]*-->", "", html)
    leftovers = re.findall(r'(?:src|href)="(?!https?:|tel:|#|data:)[^"]+"', html)  # markup only, before the scripts
    if leftovers:
        sys.exit(f"local references left: {leftovers}")
    html = html.replace("</body>", "\n".join(scripts) + "\n</body>")

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"-> {OUT} ({OUT.stat().st_size / 1024 / 1024:.1f} MB)")


if __name__ == "__main__":
    main()
