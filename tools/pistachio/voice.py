"""Pistachio the host: narration with Kokoro-82M (Apache-2.0), CPU only. Usage: python voice.py <out_dir> [only these ids]"""
import json, os, sys
import numpy as np, soundfile as sf
from kokoro import KPipeline
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
A = json.load(open(os.path.join(HERE, "album.json"), encoding="utf-8"))
SAY = {"Cynphony": "[Cynphony](/sˈɪmfəni/)", "Etude": "[Etude](/ˈAtˌud/)", "etude": "[etude](/ˈAtˌud/)", "Ternary": "[Ternary](/tˈɜɹnəɹi/)",
       "Sienna": "[Sienna](/siˈɛnə/)", "I A.": "I, A."}
pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M", device="cpu")
jobs = [("welcome", A["welcome"]), ("outro", A["outro"])] + [(t["id"], t["say"]) for t in A["tracks"]]
for name, lines in jobs:
    if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
    parts, cues, t = [], [], 0.0
    for line in lines:
        s = line
        for k, v in SAY.items(): s = s.replace(k, v)
        y = np.concatenate([r.audio.numpy() for r in pipe(s, voice="af_heart", speed=0.95)])
        cues.append([round(t, 2), round(t + len(y) / 24000, 2), line])
        parts += [y, np.zeros(int(0.4 * 24000), "float32")]; t += len(y) / 24000 + 0.4
    y = np.concatenate(parts[:-1]); sf.write(os.path.join(OUT, name + ".wav"), y, 24000)
    json.dump(cues, open(os.path.join(OUT, name + ".json"), "w", encoding="utf-8"))
    print(f"{name:12s} {len(y)/24000:5.1f}s peak {abs(y).max():.2f}", flush=True)
