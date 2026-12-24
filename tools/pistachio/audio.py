"""Voice + song -> one MP3 per track (so the page never has to swap files mid-listen), plus data.js for the page.
Usage: python audio.py <voice_dir>     (run voice.py first)"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); PAGE = os.path.join(HERE, "..", "..", "pistachio")
V = sys.argv[1]; SR = 48000; FPS = 12
A = json.load(open(os.path.join(HERE, "album.json"), encoding="utf-8"))
os.makedirs(os.path.join(PAGE, "audio"), exist_ok=True)

def voice(name):
    p = os.path.join(V, name)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", p + ".wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p + ".wav", "-af", f"volume={-16 - lufs}dB,alimiter=limit=0.85:level=false", "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "float32").reshape(-1, 2), json.load(open(p + ".json", encoding="utf-8"))

def env(y):
    n = SR // FPS; m = np.abs(y).mean(1); m = m[: len(m) // n * n].reshape(-1, n)
    return np.sqrt((m ** 2).mean(1))

def one(i):
    t = A["tracks"][i]; parts, cues, pos = [], [], 0.0
    def add(y):
        nonlocal pos; parts.append(y); s = pos; pos += len(y) / SR; return s
    gap = lambda s: add(np.zeros((int(s * SR), 2), "float32"))
    def talk(name):
        y, c = voice(name); s = add(y); cues.extend([[round(a + s, 2), round(b + s, 2), x] for a, b, x in c])
    gap(0.25)
    if i == 0: talk("welcome"); gap(0.9)
    start = pos; talk(t["id"]); gap(0.7)
    song, sr = sf.read(os.path.join(A["master_dir"], t["file"]), dtype="float32", always_2d=True); assert sr == SR
    s0 = add(song); s1 = pos; gap(1.0)
    if i == len(A["tracks"]) - 1: talk("outro"); gap(0.5)
    y = np.concatenate(parts); e = env(y); out = os.path.join(PAGE, "audio", t["id"] + ".mp3")
    ref = np.percentile(env(song), 97); lv = np.clip((e / ref) ** 0.8 * 35, 0, 35).astype(int)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "192k",
        "-metadata", f"title={t['title']}", "-metadata", f"album={A['album']}", "-metadata", f"track={i+1}", out], stdin=subprocess.PIPE); p.communicate(y.tobytes()); assert p.returncode == 0
    return dict(id=t["id"], title=t["title"], blurb=t["blurb"], start=round(start, 2), song=round(s0, 2), end=round(s1, 2), dur=round(len(y) / SR, 2),
                cues=cues, env="".join("0123456789abcdefghijklmnopqrstuvwxyz"[k] for k in lv))

with ThreadPoolExecutor(5) as ex: T = list(ex.map(one, range(len(A["tracks"]))))
open(os.path.join(PAGE, "data.js"), "w", encoding="utf-8").write("window.ALBUM=" + json.dumps(dict(fps=FPS, tracks=T), ensure_ascii=False, separators=(",", ":")) + ";\n")
for t in T: print(t["id"], t["start"], t["song"], t["end"], t["dur"])
