"""Soạn nhạc nền gốc 15 giây cho clip Alma Skin (không bản quyền bên thứ ba).

    python alma-skin-clip/tools/compose_music.py   ->  alma-skin-clip/audio/alma-theme.wav

Phong cách: sang trọng, nhẹ nhàng (spa / luxury). Rê trưởng, hợp âm đổi đúng
mốc của 6 cảnh trong clip.js (0 · 3 · 5.5 · 8 · 10.5 · 13 s); mỗi lần chuyển cảnh
có tiếng chuông + "whoosh" nhẹ khớp với hiệu ứng quét vàng.
Lớp âm: pad hợp âm, đàn hạc rải (arpeggio), bass trầm, chuông, gió, reverb.
Chỉ cần numpy.
"""
import pathlib
import wave

import numpy as np

SR = 44100
DUR = 15.0
N = int(SR * DUR)
T = np.arange(N) / SR
rng = np.random.default_rng(7)  # cố định -> lần nào chạy cũng ra cùng một bản

SCENES = [0.0, 3.0, 5.5, 8.0, 10.5, 13.0]
# (bass, pad, arp) as MIDI notes for each scene
CHORDS = [
    (38, [57, 61, 64, 66], [62, 66, 69, 73, 76]),      # Dmaj9
    (47, [54, 57, 61, 62], [59, 62, 66, 69, 73]),      # Bm9
    (43, [59, 62, 66, 69], [55, 59, 62, 66, 71]),      # Gmaj9
    (40, [55, 59, 62, 66], [59, 64, 67, 71, 74]),      # Em9
    (45, [55, 59, 62, 64], [57, 62, 64, 69, 71]),      # A9sus4
    (38, [57, 61, 64, 66, 69], [62, 66, 69, 73, 78]),  # Dmaj9 (resolve)
]


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def env_adsr(n, a, r, sustain_len):
    """attack a s, hold, release r s (all in seconds); returns n samples."""
    t = np.arange(n) / SR
    e = np.clip(t / max(a, 1e-4), 0, 1)
    rel_start = a + sustain_len
    e *= np.clip(1 - (t - rel_start) / max(r, 1e-4), 0, 1)
    return e ** 1.5


def add(buf, start, sig, pan=0.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, i:i + len(sig)] += sig * l
    buf[1, i:i + len(sig)] += sig * r


def pad_note(m, length):
    n = int((length + 1.2) * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for cents in (-7, 0, 6):
        ff = f * 2 ** (cents / 1200)
        sig += np.sin(2 * np.pi * ff * t) + 0.28 * np.sin(4 * np.pi * ff * t) + 0.08 * np.sin(6 * np.pi * ff * t)
    trem = 1 + 0.06 * np.sin(2 * np.pi * 0.35 * t + rng.random() * 6)
    return sig * trem * env_adsr(n, 0.7, 1.1, length - 0.6) / 3


def harp(m, vel=1.0, ring=2.4):
    n = int(ring * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for k in range(1, 7):
        sig += (1 / k ** 1.6) * np.sin(2 * np.pi * f * k * t * (1 + 0.0004 * k)) * np.exp(-t * (1.6 + 1.1 * k))
    attack = np.clip(t / 0.004, 0, 1)
    return sig * attack * vel


def bass(m, length):
    n = int((length + 0.6) * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.sin(2 * np.pi * f * t) + 0.22 * np.sin(4 * np.pi * f * t)
    return sig * env_adsr(n, 0.08, 0.5, length - 0.1)


def chime(m, vel=1.0):
    n = int(3.0 * SR)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for ratio, amp, dec in ((1, 1, 1.4), (2.76, 0.45, 2.6), (5.4, 0.25, 4.0), (8.93, 0.12, 6.0)):
        sig += amp * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * dec)
    return sig * np.clip(t / 0.002, 0, 1) * vel


def band_noise(n, lo, hi):
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    spec[(freqs < lo) | (freqs > hi)] = 0
    out = np.fft.irfft(spec, n)
    return out / (np.abs(out).max() + 1e-9)


def whoosh(length=1.3, peak=0.55):
    n = int(length * SR)
    t = np.arange(n) / SR
    e = np.where(t < peak, (t / peak) ** 2, np.exp(-(t - peak) * 5))
    return band_noise(n, 700, 7000) * e


def reverb(x, seconds=2.6, decay=1.1, wet=0.32):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.empty_like(x)
    size = 1 << int(np.ceil(np.log2(x.shape[1] + n)))
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / decay * 3)
        ir[: int(0.012 * SR)] = 0                     # pre-delay
        ir /= np.sqrt((ir ** 2).sum())
        y = np.fft.irfft(np.fft.rfft(x[ch], size) * np.fft.rfft(ir, size), size)[: x.shape[1]]
        out[ch] = x[ch] * (1 - wet) + y * wet * 3.2
    return out


def compose():
    pad = np.zeros((2, N)); arp = np.zeros((2, N)); low = np.zeros((2, N)); fx = np.zeros((2, N))
    step = 0.1875  # 16th note at 80 bpm

    for i, (b, pad_notes, arp_notes) in enumerate(CHORDS):
        start = SCENES[i]
        end = SCENES[i + 1] if i + 1 < len(SCENES) else DUR
        length = end - start

        for j, m in enumerate(pad_notes):
            add(pad, start, pad_note(m, length) * 0.075, pan=(-0.5 + j / max(1, len(pad_notes) - 1)) * 0.8)
        add(low, start, bass(b, length) * 0.14)

        # harp arpeggio: sparse in the intro, flowing in the middle, a rising flourish at the end
        if i == 0:
            times = np.arange(0.9, length, step * 2)
        elif i == len(CHORDS) - 1:
            times = np.arange(0.0, 1.3, step * 0.75)
        else:
            times = np.arange(0.0, length - 0.05, step)
        pattern = arp_notes + arp_notes[-2:0:-1]  # up-down
        for k, tt in enumerate(times):
            m = pattern[k % len(pattern)] if i < len(CHORDS) - 1 else (arp_notes + [n + 12 for n in arp_notes])[k % 10]
            vel = (0.9 if k % 4 == 0 else 0.6) * (1.15 if k == 0 else 1)
            add(arp, start + tt, harp(m, vel) * 0.2, pan=0.35 if k % 2 else -0.35)

        # transition accents (match the gold sweep / iris in the clip)
        add(fx, start, chime(arp_notes[-1] + 12, 0.9 if i in (0, 5) else 0.6) * 0.1, pan=0.2)
        if i > 0:
            add(fx, start - 0.35, whoosh() * 0.06, pan=-0.2 if i % 2 else 0.2)
            boom_n = int(1.2 * SR); tb = np.arange(boom_n) / SR
            boom = np.sin(2 * np.pi * (70 * np.exp(-tb * 3) + 38) * tb) * np.exp(-tb * 3.5)
            add(low, start, boom * 0.14)

    # final shimmer: high chime cluster on the resolve
    for d, m in ((0.0, 90), (0.18, 93), (0.36, 97)):
        add(fx, 13.0 + d, chime(m, 0.5) * 0.07, pan=(d - 0.18) * 3)

    mix = reverb(pad + arp + fx) + low
    # gentle fades (the MP4 mux adds its own fade-out too)
    fade_in = np.clip(T / 0.25, 0, 1)
    fade_out = np.clip((DUR - T) / 1.0, 0, 1)
    mix *= fade_in * fade_out
    mix /= np.abs(mix).max() / 0.89
    return mix


def main():
    out = pathlib.Path(__file__).resolve().parent.parent / "audio" / "alma-theme.wav"
    out.parent.mkdir(exist_ok=True)
    data = (compose().T * 32767).astype("<i2")
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(data.tobytes())
    print(f"-> {out}")


if __name__ == "__main__":
    main()
