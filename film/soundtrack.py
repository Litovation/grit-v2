"""Synthesize the GRIT intro score, locked to the film's timeline (site/film/film.js).
usage: python3 film/soundtrack.py film/out/score.wav
Everything is generated: a low drone, taiko-like hits, a koto-like pluck in the Japanese
"in" scale (D Eb G A Bb), risers and wind. Deterministic (fixed seed)."""
import sys
import wave
import numpy as np
from scipy import signal

SR = 48000
DUR = 41.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N)
R = np.zeros(N)


def t_axis(n):
    return np.arange(n) / SR


def add(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gain * gl * 1.414
    R[i:i + len(sig)] += sig * gain * gr * 1.414


def env_adsr(n, a, d, s, r, hold):
    e = np.zeros(n)
    A, D, H, Rl = int(a * SR), int(d * SR), int(hold * SR), int(r * SR)
    k = 0
    for seg in (np.linspace(0, 1, A, endpoint=False), np.linspace(1, s, D, endpoint=False), np.full(H, s), np.linspace(s, 0, Rl)):
        m = min(len(seg), n - k)
        if m <= 0:
            break
        e[k:k + m] = seg[:m]
        k += m
    return e


def lp(x, fc, order=2):
    b, a = signal.butter(order, min(fc / (SR / 2), 0.99), 'low')
    return signal.lfilter(b, a, x)


def hp(x, fc, order=2):
    b, a = signal.butter(order, fc / (SR / 2), 'high')
    return signal.lfilter(b, a, x)


def bp(x, lo, hi, order=2):
    b, a = signal.butter(order, [lo / (SR / 2), min(hi / (SR / 2), 0.99)], 'band')
    return signal.lfilter(b, a, x)


# ---------- instruments ----------
def taiko(size=1.0, dur=2.2):
    n = int(dur * SR)
    t = t_axis(n)
    f = 46 * size ** -0.4 + 95 * np.exp(-t * 22)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * (2.4 / size))
    skin = bp(rng.standard_normal(n), 120, 900) * np.exp(-t * 28) * 0.6
    slap = hp(rng.standard_normal(n), 2500) * np.exp(-t * 90) * 0.25
    x = body + skin + slap
    return np.tanh(x * 1.6) * 0.8


def sub_drop(dur=3.0, f0=70, f1=28):
    n = int(dur * SR)
    t = t_axis(n)
    f = f1 + (f0 - f1) * np.exp(-t * 2.2)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.1)


def koto(freq, dur=3.5, bright=0.5):
    """Karplus-Strong pluck, block-vectorised."""
    n = int(dur * SR)
    P = int(SR / freq)
    y = np.zeros(n + P + 1)
    y[:P] = lp(rng.uniform(-1, 1, P), 2000 + 6000 * bright)
    decay = 0.996
    k = P
    while k < n:
        m = min(P, n - k)
        prev = y[k - P:k - P + m]
        prev2 = y[k - P - 1:k - P - 1 + m] if k - P - 1 >= 0 else np.concatenate(([0], y[k - P:k - P + m - 1]))
        y[k:k + m] = decay * (0.5 * prev + 0.5 * prev2)
        k += m
    out = y[:n]
    # pitch-bend "oshide" flavour: tiny upward glide at the start
    return out * np.minimum(1, t_axis(n) * 400)


def whoosh(dur=1.2, lo=300, hi=6000, rise=True):
    n = int(dur * SR)
    t = t_axis(n)
    noise = rng.standard_normal(n)
    # sweep a band through the noise in short blocks
    out = np.zeros(n)
    blk = 1024
    for k in range(0, n, blk):
        u = k / n
        u = u if rise else 1 - u
        fc = lo * (hi / lo) ** u
        seg = noise[k:k + blk]
        out[k:k + blk] = bp(seg, fc * 0.7, fc * 1.4, 1)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    return out * e


def riser(dur=2.0, f0=110, f1=880):
    n = int(dur * SR)
    t = t_axis(n)
    u = t / dur
    f = f0 * (f1 / f0) ** (u ** 2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.25 * np.sin(3.01 * ph)) * 0.3
    nz = hp(rng.standard_normal(n), 1500) * 0.25
    return (tone + nz) * u ** 2.2


def pad(freqs, dur, attack=1.5, release=2.5, cutoff=1400, detune=0.004):
    n = int(dur * SR)
    t = t_axis(n)
    x = np.zeros(n)
    for f in freqs:
        for d in (-detune, 0, detune):
            ph = 2 * np.pi * f * (1 + d) * t + rng.uniform(0, 6.28)
            x += signal.sawtooth(ph) * 0.25
    x = lp(x, cutoff, 2)
    e = env_adsr(n, attack, 0.5, 0.85, release, max(0, dur - attack - 0.5 - release))
    return x * e / len(freqs)


def tick(freq=2400, dur=0.12):
    n = int(dur * SR)
    t = t_axis(n)
    return (np.sin(2 * np.pi * freq * t) * np.exp(-t * 60) + hp(rng.standard_normal(n), 4000) * np.exp(-t * 120) * 0.3)


def ping(freq, dur=1.4):
    n = int(dur * SR)
    t = t_axis(n)
    return (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 6)) * np.exp(-t * 3.5)


D2, A2, D3, F3, A3 = 73.42, 110.0, 146.83, 174.61, 220.0
IN = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99]  # D Eb G A Bb D' Eb' G'

# ---------- the score ----------
# 0.0 - 4.35  intro: NIAT presents → red sun → GRIT logo → riser into the window
add(pad([D2, A2], 4.6, attack=1.2, release=0.8, cutoff=600), 0.1, 0.55)
add(koto(IN[0], 3), 0.3, 0.25, -0.2)
add(koto(IN[3], 3), 0.55, 0.18, 0.2)
add(taiko(1.4), 1.45, 0.9)
add(sub_drop(2.2), 1.45, 0.5)
add(whoosh(0.9, 400, 7000), 1.85, 0.35, 0.3)
add(taiko(0.8), 2.62, 0.5, 0.15)
add(koto(IN[5], 3, 0.8), 2.62, 0.35, 0.1)
add(koto(IN[3], 3, 0.6), 2.82, 0.22, -0.1)
add(riser(1.7, 90, 1200), 2.65, 0.4)
# 4.35  the window opens: impact
add(taiko(1.6, 3), 4.35, 1.0)
add(sub_drop(3.2, 80, 26), 4.35, 0.7)
add(whoosh(1.6, 200, 9000, rise=False), 4.3, 0.4)

# 4.35 - 16.9  descent over Japan
add(pad([D2, A2, D3, F3], 12.8, attack=2.5, release=2.0, cutoff=1100), 4.4, 1.1)
add(lp(rng.standard_normal(int(12 * SR)), 500) * env_adsr(int(12 * SR), 3, 1, 0.8, 4, 4) * 0.5, 4.6, 0.35)  # high-altitude wind
for k, (at, note) in enumerate([(5.75, 0), (6.15, 2), (6.55, 3), (7.3, 4), (7.7, 3)]):
    add(koto(IN[note], 3.2, 0.55), at, 0.32, -0.3 + 0.15 * k)
add(taiko(1.2), 5.75, 0.75)
add(whoosh(2.2, 150, 5000), 8.3, 0.55)          # into the clouds
add(whoosh(1.8, 3000, 200, rise=False), 9.6, 0.4)  # out below the deck
add(sub_drop(2.5, 60, 30), 10.55, 0.45)
for i in range(7):                               # city pings as the labels land
    add(ping(IN[[0, 2, 3, 4, 5, 3, 6][i]] * 2, 1.2), 10.8 + i * 0.16, 0.08, -0.6 + 0.2 * i)
add(tick(1800), 10.9, 0.15)
add(taiko(1.0), 14.05, 0.7)
add(koto(IN[5], 3, 0.7), 14.05, 0.3, 0.2)
add(koto(IN[2], 3, 0.6), 14.19, 0.25, -0.2)
add(riser(1.4, 120, 1500), 15.6, 0.45)

# 16.9 - 25.8  the red sun → 根性 → the climb
add(taiko(1.7, 3), 17.0, 1.0)
add(taiko(1.2, 2.5), 17.22, 0.7, -0.2)
add(sub_drop(3.5, 90, 24), 17.0, 0.75)
add(pad([D2, A2, D3, 233.08], 9.0, attack=1.0, release=2.0, cutoff=1000), 17.0, 0.8)
# heartbeat taiko that quickens with altitude
bt, gap = 18.4, 0.72
while bt < 25.6:
    add(taiko(0.9), bt, 0.42 + 0.25 * (bt - 18.4) / 7.2, 0.1)
    add(taiko(0.7), bt + gap * 0.38, 0.22, -0.1)
    bt += gap
    gap = max(0.42, gap * 0.965)
# ascending pluck line
asc = [0, 1, 2, 3, 4, 5, 6, 7]
for k, n in enumerate(asc):
    add(koto(IN[n], 2.5, 0.5 + 0.05 * k), 18.6 + k * 0.85, 0.24, -0.4 + 0.1 * k)
for k in range(4):                               # stat cards
    add(tick(2600 - 200 * k), 21.7 + k * 0.32, 0.22, -0.45 + 0.3 * k)
add(riser(1.8, 110, 1800), 24.1, 0.5)

# 25.8 - 34.6  boarding: brighter, the formation locks
add(whoosh(0.9, 300, 8000), 25.75, 0.5, 0.2)
add(taiko(1.3), 26.45, 0.85)
add(pad([D3, F3 * 1.0595, A3, 293.66], 8.6, attack=0.8, release=1.8, cutoff=2200), 26.4, 0.85)  # D major colour
pulse = 26.7
while pulse < 33.9:
    add(hp(rng.standard_normal(int(0.08 * SR)), 6000) * np.exp(-t_axis(int(0.08 * SR)) * 50), pulse, 0.12, 0.3)
    pulse += 0.2
for k in range(3):                               # gate cards
    add(taiko(1.0), 29.7 + k * 0.28, 0.5, -0.3 + 0.3 * k)
    add(koto([IN[5], IN[6], IN[7]][k], 2.5, 0.8), 29.7 + k * 0.28, 0.25, -0.3 + 0.3 * k)
add(riser(1.6, 140, 2200), 33.4, 0.55)

# 35.0 end card: final hit and a held chord
add(taiko(1.8, 3.5), 35.0, 1.0)
add(sub_drop(4.0, 85, 26), 35.0, 0.8)
add(pad([D2, A2, D3, 369.99, A3], 6.0, attack=0.3, release=3.2, cutoff=1800), 35.0, 0.9)
add(koto(IN[5], 4, 0.7), 35.05, 0.3, 0.2)
add(koto(IN[3], 4, 0.6), 35.25, 0.25, -0.2)
add(koto(IN[0] * 2 * 1.0, 4, 0.6), 35.7, 0.22, 0.0)

# ---------- mix ----------
mix = np.stack([L, R], axis=1)
# gentle room: a few decaying echoes
for d, g in ((0.031, 0.18), (0.047, 0.15), (0.089, 0.1), (0.13, 0.07)):
    k = int(d * SR)
    mix[k:, 0] += mix[:-k, 1] * g
    mix[k:, 1] += mix[:-k, 0] * g
fade = np.ones(N)
fo = int(1.5 * SR)
fade[-fo:] = np.linspace(1, 0, fo) ** 2
mix *= fade[:, None]
mix = np.tanh(mix / (np.max(np.abs(mix)) + 1e-9) * 1.4) * 0.89
data = (mix * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(data.tobytes())
print('wrote', sys.argv[1], f'{DUR}s')
