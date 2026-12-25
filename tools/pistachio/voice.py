"""Pistachio the host: narration by ElevenLabs (v4, voice "Jessica"). The key comes from ELEVENLABS_API_KEY; about 1000 credits for everything.
Free plan: non-commercial, and the page must credit elevenlabs.io. Usage: python voice.py <out_dir> [only these ids]
Writes <id>.wav and <id>.json (when each line is spoken, for the speech bubbles)."""
import base64, json, os, subprocess, sys, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
A = json.load(open(os.path.join(HERE, "album.json"), encoding="utf-8")); VOICE = "cgSgspJ2msm6clMCkdW9"
SAY = {"Cynphony": "Symphony", "Etude": "Étude", "etude": "étude", "X, L, Y, N, I, A.": "X... L... Y... N... I... A."}
ACT = {"welcome": ["[warmly]", "[amused]", "[warmly]", "[softly]"], "outro": ["[happily]", "[warmly]", "[playfully]"], "cynphony": ["[excited]"], "ternary": ["[playfully]"],
       "etude2": ["[amused]"], "heavy": ["[mischievously]"], "etude1": ["[sighs]"], "sienna": ["[dreamily]"], "mockingbird": ["[tenderly]"], "study3": ["[softly]"],
       "study1": ["[cheerfully]", "[playfully]"], "mockingbird2": ["[curious]"], "porter": ["[softly]", "[gently]"], "flight": ["[excited]"], "xlynia": ["[dramatically]"]}
def speak(name, lines):
    text, spans = "", []
    for k, line in enumerate(lines):
        s = line
        for a, b in SAY.items(): s = s.replace(a, b)
        act = ACT.get(name, []); text += ("\n\n" if text else "") + (act[k] + " " if k < len(act) else ""); spans.append((len(text), len(text) + len(s))); text += s
    r = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128", headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"},
        data=json.dumps({"text": text, "model_id": "eleven_v4", "seed": 7 if name == "etude1" else 1996}).encode())
    try:
        with urllib.request.urlopen(r, timeout=120) as x: d, cost = json.load(x), x.headers.get("character-cost")
    except urllib.error.HTTPError as e: sys.exit(f"{name}: {e.code} {e.read()[:300]}")
    al = d["alignment"]; ch, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    mp3 = os.path.join(OUT, name + ".mp3"); open(mp3, "wb").write(base64.b64decode(d["audio_base64"]))
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", mp3, "-ac", "1", os.path.join(OUT, name + ".wav")], check=True)
    if "".join(ch) != text: print(name, "ALIGNMENT DIFFERS", repr("".join(ch))[:200])
    cues = [[round(st[a], 2), round(en[b - 1], 2), line] for (a, b), line in zip(spans, lines)]
    json.dump(cues, open(os.path.join(OUT, name + ".json"), "w", encoding="utf-8")); print(f"{name:12s} {en[-1]:5.1f}s cost {cost}", [c[:2] for c in cues], flush=True)
for name, lines in [("welcome", A["welcome"]), ("outro", A["outro"])] + [(t["id"], t["say"]) for t in A["tracks"]]:
    if len(sys.argv) < 3 or name in sys.argv[2:]: speak(name, lines)
