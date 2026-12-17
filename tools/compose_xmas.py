"""Nhạc nền Giáng Sinh / chào đón 2027 cho trang Alma Skin.

    python alma-skin-clip/tools/compose_xmas.py
      -> alma-skin-clip/audio/xmas-2027.wav  (+ .mp3 nếu có ffmpeg)

Giai điệu: "We Wish You a Merry Christmas" – dân ca Anh truyền thống (public
domain), câu kết "...and a Happy New Year" hợp chủ đề đón năm mới. Bản phối và
toàn bộ âm thanh được tổng hợp tại đây bằng numpy, không dùng bản thu nào.

Bố cục (3/4, 120 bpm, Sol trưởng):
  intro  – chuông xe trượt tuyết + celesta rải hợp âm
  lượt 1 – hộp nhạc hát giai điệu, dây êm
  lượt 2 – chuông (glockenspiel) + celesta "um-pa-pa" + bass + chuông xe trượt
  lượt 3 – nâng tông lên La trưởng, giai điệu bè quãng tám, nhịp chậm dần,
           kết bằng chùm chuông lấp lánh
"""
import pathlib
import shutil
import subprocess
import wave

import numpy as np

SR = 44100
rng = np.random.default_rng(2027)

# melody of one pass: (MIDI note, beats). Pass starts on the pickup beat.
MELODY = [
    (62, 1),                                            # We
    (67, 1), (67, .5), (69, .5), (67, .5), (66, .5),    # wish you a mer-ry
    (64, 1), (64, 1), (64, 1),                          # Christ-mas we
    (69, 1), (69, .5), (71, .5), (69, .5), (67, .5),    # wish you a mer-ry
    (66, 1), (62, 1), (62, 1),                          # Christ-mas we
    (71, 1), (71, .5), (72, .5), (71, .5), (69, .5),    # wish you a mer-ry
    (67, 1), (64, 1), (62, .5), (62, .5),               # Christ-mas and a
    (64, 1), (69, 1), (66, 1),                          # hap-py New
    (67, 2),                                            # Year
]
# harmony per beat of bars 1..8 (24 beats): (bass, chord tones)
G, C, A7, D, B7, EM, D7 = (
    (43, [55, 59, 62, 67]), (48, [55, 60, 64, 67]), (45, [55, 61, 64, 69]), (50, [54, 57, 62, 66]),
    (47, [54, 59, 63, 66]), (40, [55, 59, 64, 67]), (38, [54, 57, 60, 66]),
)
BARS = [[G] * 3, [C] * 3, [A7] * 3, [D] * 3, [B7] * 3, [EM] * 3, [C, D7, D7], [G] * 3]

BEAT = 0.5          # 120 bpm
INTRO = 3           # beats before the first pickup
PASS = 24           # beats per pass (pickup + 8 bars, the last beat is the next pickup)
FIRST_BAR = INTRO + 1
RIT_FROM = FIRST_BAR + 2 * PASS + 15    # last pass, bar 6
FINAL_BEAT = FIRST_BAR + 2 * PASS + 21  # last "Year"


def sec(b):
    """beat -> seconds, with a ritardando in the last bars"""
    if b <= RIT_FROM:
        return b * BEAT
    x = b - RIT_FROM
    k = 0.045  # seconds added per beat, per beat
    return RIT_FROM * BEAT + BEAT * x + k * x * x / 2


TOTAL = sec(FINAL_BEAT) + 6.5
N = int(TOTAL * SR)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add(buf, start, sig, pan=0.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, i:i + len(sig)] += sig * l
    buf[1, i:i + len(sig)] += sig * r


def tine(m, partials, ring, vel=1.0, attack=0.002):
    n = int(ring * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for ratio, amp, dec in partials:
        sig += amp * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * dec)
    return sig * np.clip(t / attack, 0, 1) * vel


def music_box(m, vel=1.0):
    return tine(m, ((1, 1, 2.0), (2.0, .32, 3.6), (3.01, .1, 6), (5.43, .05, 9), (8.9, .02, 14)), 2.6, vel)


def glock(m, vel=1.0):
    return tine(m, ((1, 1, 1.3), (2.76, .4, 2.4), (5.4, .2, 4), (8.93, .08, 7)), 3.0, vel)


def celesta(m, vel=1.0):
    return tine(m, ((1, 1, 3.2), (2, .22, 6), (4, .06, 10)), 1.6, vel, attack=0.003)


def strings(m, length):
    n = int((length + 1.0) * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for cents in (-6, 0, 5):
        ff = f * 2 ** (cents / 1200) * (1 + 0.002 * np.sin(2 * np.pi * 5.2 * t))  # light vibrato
        sig += np.sin(2 * np.pi * ff * t) + .3 * np.sin(4 * np.pi * ff * t) + .1 * np.sin(6 * np.pi * ff * t)
    a, r = 0.35, 0.8
    e = np.clip(t / a, 0, 1) * np.clip(1 - (t - length) / r, 0, 1)
    return sig * e ** 1.4 / 3


def pizz(m, vel=1.0):
    n = int(1.0 * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .1 * np.sin(6 * np.pi * f * t)
    return sig * np.exp(-t * 4.5) * np.clip(t / 0.004, 0, 1) * vel


def band_noise(n, lo, hi):
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    spec[(freqs < lo) | (freqs > hi)] = 0
    out = np.fft.irfft(spec, n)
    return out / (np.abs(out).max() + 1e-9)


JINGLE_NOISE = band_noise(int(0.25 * SR), 5000, 12000)


def jingle(vel=1.0):
    """sleigh bells: a few tiny detuned bells + a shimmer of noise"""
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for _ in range(6):
        f = rng.uniform(3600, 8200)
        off = int(rng.uniform(0, 0.03) * SR)
        tt = t[: n - off]
        sig[off:] += np.sin(2 * np.pi * f * tt) * np.exp(-tt * rng.uniform(22, 38)) * rng.uniform(.4, 1)
    sig[: len(JINGLE_NOISE)] += JINGLE_NOISE[: n] * np.exp(-t[: len(JINGLE_NOISE)] * 30) * .6
    return sig * vel / 4


def reverb(x, seconds=3.0, decay=1.4, wet=0.3):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.empty_like(x)
    size = 1 << int(np.ceil(np.log2(x.shape[1] + n)))
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / decay * 3)
        ir[: int(0.015 * SR)] = 0
        ir /= np.sqrt((ir ** 2).sum())
        y = np.fft.irfft(np.fft.rfft(x[ch], size) * np.fft.rfft(ir, size), size)[: x.shape[1]]
        out[ch] = x[ch] * (1 - wet) + y * wet * 3.0
    return out


def compose():
    lead = np.zeros((2, N)); acc = np.zeros((2, N)); pad = np.zeros((2, N)); low = np.zeros((2, N)); bells = np.zeros((2, N))

    # ---- intro: sleigh-bell shake and a celesta run up the G chord
    for k in range(12):
        add(bells, k * BEAT / 4, jingle(.45 + .5 * k / 12), pan=.3)
    for k, m in enumerate([67, 71, 74, 79, 83, 86]):
        add(acc, 0.15 + k * 0.17, celesta(m, .7), pan=-.4 + k * .16)

    for p in range(3):
        key = 2 if p == 2 else 0                  # last pass a whole tone higher (A major)
        start_beat = FIRST_BAR - 1 + p * PASS     # the pickup
        b = start_beat
        for i, (m, dur) in enumerate(MELODY):
            if i == len(MELODY) - 1 and p < 2:
                dur = 1                           # "Year" is shortened by the next pickup
            t0 = sec(b)
            final = p == 2 and i == len(MELODY) - 1
            accent = 1.0 if dur >= 1 else .8
            if p == 0:
                add(lead, t0, music_box(m + key + 12, accent), pan=.1)
            elif p == 1:
                add(lead, t0, glock(m + key + 12, accent * .9), pan=.1)
                add(lead, t0, music_box(m + key, accent * .45), pan=-.2)
            else:
                add(lead, t0, glock(m + key + 12, accent * (1.2 if final else .9)), pan=.15)
                add(lead, t0, music_box(m + key + 24, accent * .35), pan=-.25)
                add(pad, t0, strings(m + key, sec(b + dur) - t0 + (2.5 if final else 0)) * .5, pan=.0)
            b += dur

        # harmony, bar by bar
        for bar, chords in enumerate(BARS):
            for beat, (bs, tones) in enumerate(chords):
                gb = FIRST_BAR + p * PASS + bar * 3 + beat
                if gb > FINAL_BEAT:
                    continue
                t0 = sec(gb)
                length = sec(gb + 1) - t0
                last = gb == FINAL_BEAT
                # strings swell under every pass, held through the final chord
                if beat == 0 or chords[beat] is not chords[beat - 1]:
                    run = sum(1 for c in chords[beat:] if c is chords[beat])
                    hold = sec(gb + run) - t0 + (4.0 if last else 0)
                    for j, m in enumerate(tones):
                        add(pad, t0, strings(m + key, hold) * (.05 if p == 0 else .075), pan=-.6 + j * .4)
                if p >= 1:
                    if beat == 0:                 # oom
                        add(low, t0, pizz(bs + key, 1.0 if not last else 1.3) * .5)
                    else:                         # pah-pah on the celesta
                        for j, m in enumerate(tones[1:]):
                            add(acc, t0 + j * .012, celesta(m + key + 12, .5), pan=.45)
                    # sleigh bells: beats 2 and 3 in pass 2, every eighth in pass 3
                    if p == 1 and beat > 0:
                        add(bells, t0, jingle(.7), pan=.35)
                    if p == 2 and not last:
                        add(bells, t0, jingle(.85), pan=.35)
                        add(bells, t0 + length / 2, jingle(.5), pan=.35)
                elif beat == 0:
                    add(low, t0, pizz(bs + key, .5) * .4)

    # ---- ending: sparkle of high bells over the last chord, and a final shake
    t_end = sec(FINAL_BEAT)
    for k, m in enumerate([81, 85, 88, 93, 97, 100]):
        add(bells, t_end + .25 + k * .11, glock(m, .45), pan=-.5 + k * .2)
    for k in range(10):
        add(bells, t_end + 1.4 + k * .06, jingle(.6 * (1 - k / 10)), pan=.35)

    dry = lead * .26 + acc * .1 + pad * .9 + bells * .5
    mix = reverb(dry) + low * .55
    tt = np.arange(N) / SR
    mix *= np.clip(tt / .05, 0, 1) * np.clip((TOTAL - tt) / 2.5, 0, 1)
    mix /= np.abs(mix).max() / 0.89
    return mix


def main():
    out = pathlib.Path(__file__).resolve().parent.parent / "audio" / "xmas-2027.wav"
    out.parent.mkdir(exist_ok=True)
    data = (compose().T * 32767).astype("<i2")
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(data.tobytes())
    print(f"-> {out} ({TOTAL:.1f}s)")
    if shutil.which("ffmpeg"):
        mp3 = out.with_suffix(".mp3")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-af", "loudnorm=I=-17:TP=-1.5",
                        "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", str(mp3)], check=True)
        print(f"-> {mp3} ({mp3.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
