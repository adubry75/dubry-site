"""Mockingbird II's video: the Mockingbird film's watercolours (no captions, mostly takes the film never used), slow moves, drifting lights.
Usage: python paintings.py <out.mp4>   (encodes with NVENC: run it through gpuq)"""
import subprocess, sys, numpy as np, cv2
SRC = "C:/Users/adubr/source/repos/MusicVideos/Mockingbird/out/wc/"; W, H, FPS, XF, TOTAL = 1280, 720, 30, 1.6, 136
SHOTS = [("w10_end_C_s22", .5, .5, 1.1, .58, .42, 1.3), ("w02b_C_s55", .4, .5, 1.28, .52, .5, 1.1), ("w04_flight_B_s11", .4, .58, 1.3, .58, .46, 1.12), ("w04_flight_C_s11", .56, .46, 1.12, .45, .56, 1.32),
         ("w05_nest_B_s22", .42, .45, 1.12, .52, .52, 1.3), ("w05_nest_B_s11", .56, .54, 1.32, .5, .5, 1.12), ("w06_wire_C_s33", .4, .5, 1.12, .6, .44, 1.28), ("w07b_C_s66", .45, .52, 1.28, .55, .46, 1.12),
         ("w08b_C_s66", .5, .5, 1.12, .58, .48, 1.32), ("w09b_C_s66", .56, .48, 1.3, .5, .5, 1.1), ("w10e_C_s84", .46, .5, 1.12, .56, .44, 1.28)]
n = TOTAL * FPS; step = (TOTAL + XF) / len(SHOTS); L = step  # shot k runs [k*step - XF, (k+1)*step - XF + XF]
img = [cv2.imread(SRC + s[0] + ".png") for s in SHOTS]
def view(k, t):
    _, x0, y0, z0, x1, y1, z1 = SHOTS[k]; u = min(1, max(0, (t - k * step + XF) / (step + XF))); u = u * u * (3 - 2 * u) * .6 + u * .4
    x, y, z = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u; h, w = img[k].shape[:2]; s = W / w * z
    hw, hh = W / 2 / s, H / 2 / s; cx = min(max(x * w, hw), w - hw); cy = min(max(y * h, hh), h - hh)
    return cv2.warpAffine(img[k], np.float32([[s, 0, W / 2 - cx * s], [0, s, H / 2 - cy * s]]), (W, H), flags=cv2.INTER_AREA if s < .9 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
rng = np.random.default_rng(2); P = 26; px, py, sp, ph, sz = rng.uniform(0, W, P), rng.uniform(0, H, P), rng.uniform(9, 24, P), rng.uniform(0, 6.28, P), rng.uniform(5, 11, P)
def glow(r):
    q = int(r * 4); g = np.mgrid[-q:q + 1, -q:q + 1]; d = np.sqrt((g ** 2).sum(0)) / r; return (np.exp(-d * d * 1.6) * .55 + np.exp(-d * d * 9) * .8)[..., None] * np.float32([110, 225, 245])
G = [glow(r) for r in sz]
ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "h264_nvenc", "-preset", "p6", "-tune", "hq", "-profile:v", "high", "-rc", "vbr", "-cq", "25", "-b:v", "0", "-maxrate", "3000k", "-bufsize", "6000k", "-g", "60", "-bf", "2", "-spatial-aq", "1", "-temporal-aq", "1",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", sys.argv[1]], stdin=subprocess.PIPE)
for i in range(n):
    t = i / FPS; k = min(len(SHOTS) - 1, int(t / step)); f = view(k, t); into = t - (k + 1) * step + XF
    if into > 0 and k + 1 < len(SHOTS): a = into / XF; a = a * a * (3 - 2 * a); f = cv2.addWeighted(f, 1 - a, view(k + 1, t), a, 0)
    for j in range(P):
        x = int((px[j] + 26 * np.sin(t * .35 + ph[j]) + t * 4) % (W + 80) - 40); y = int((py[j] - sp[j] * t) % (H + 80) - 40); g = G[j]; q = g.shape[0] // 2; b = .55 + .45 * np.sin(t * 1.7 + ph[j] * 3)
        x0, x1, y0, y1 = max(0, x - q), min(W, x + q + 1), max(0, y - q), min(H, y + q + 1)
        if x0 < x1 and y0 < y1: c = f[y0:y1, x0:x1]; f[y0:y1, x0:x1] = np.clip(c + g[y0 - y + q:y1 - y + q, x0 - x + q:x1 - x + q] * b * (1 - c / 330), 0, 255).astype(np.uint8)
    e = min(1, t / 1.2, (TOTAL - t) / 1.5); ff.stdin.write((f if e >= 1 else (f * max(0, e)).astype(np.uint8)).tobytes())
ff.stdin.close(); sys.exit(ff.wait())
