#!/usr/bin/env python3
"""Baut aus den 33-Sekunden-Ausschnitten in audio-quellen/ Stücke mit Ausklang.

Die Ausschnitte enden mitten in voller Lautstärke. Jedes Stück läuft deshalb bis
zu einem Punkt, der im Takt zu einer früheren Stelle passt, wiederholt den Teil
dazwischen und klingt dann aus. Alle Stücke werden gleich laut.

Aufruf: python3 scripts/musik-bauen.py   (braucht numpy und ffmpeg)
"""
import re
import subprocess
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SR = 44100
LUFS = -18.0
BLENDE = 0.12  # Sekunden Überblendung an der Nahtstelle
AUSKLANG = 7.0
# Datei: (Sprung von, nach, Zahl der Wiederholungen) in Sekunden
STUECKE = {
    'Neon_Dreams': (30.56, 14.87, 3),
    'Virtual_Dreamscape': (22.65, 4.56, 3),
    'Digital_Dreamscape': (30.74, 16.27, 3),
}


def lesen(pfad):
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(pfad), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(roh, np.float32).reshape(-1, 2).astype(np.float64)


def lautheit(x):
    aus = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'],
                         input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stderr.decode()
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', aus)[-1])


def feinabgleich(x, von, nach):
    """Verschiebt die Zielstelle um höchstens 40 ms, bis die Wellenformen am besten passen."""
    m = x.mean(1)
    w = int(0.4 * SR)
    ziel = m[von - w // 2: von + w // 2]
    best = max(range(-int(0.04 * SR), int(0.04 * SR), 4),
               key=lambda d: np.corrcoef(ziel, m[nach + d - w // 2: nach + d + w // 2])[0, 1])
    return nach + best


def anhaengen(a, b_quelle, start, ende):
    n = int(BLENDE * SR)
    k = np.linspace(0, np.pi / 2, n)[:, None]
    naht = a[-n:] * np.cos(k) + b_quelle[start - n:start] * np.sin(k)
    return np.vstack([a[:-n], naht, b_quelle[start:ende]])


def bauen(name, von_s, nach_s, mal):
    x = lesen(ROOT / 'audio-quellen' / f'{name}.mp3')
    von = int(von_s * SR)
    nach = feinabgleich(x, von, int(nach_s * SR))
    y = x[:von]
    for _ in range(mal):
        y = anhaengen(y, x, nach, von)
    n = int(AUSKLANG * SR)
    y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    y *= 10 ** ((LUFS - lautheit(y)) / 20)
    spitze = np.abs(y).max()
    if spitze > 0.98:
        y *= 0.98 / spitze
    ziel = ROOT / 'public' / 'audio' / f'{name.lower().replace("_", "-")}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '160k', str(ziel)],
                   input=y.astype(np.float32).tobytes(), check=True)
    print(f'{ziel.name}: {len(y) / SR:.1f} s, Spitze {np.abs(y).max():.2f}, {lautheit(y):.1f} LUFS')


for stueck, werte in STUECKE.items():
    bauen(stueck, *werte)
