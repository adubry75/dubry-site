"""Etude II's video: the Mandelbrot dive at a sixth of its speed and darker, because the full-speed zoom flickers (hard on migraines).
In-between frames: the zoom is exact (x1.027 per source frame about the centre), so both neighbours are scaled into place and cross-faded.
Usage: python slowzoom.py <out.mp4>   (encodes with NVENC: run it through gpuq)"""
import subprocess, sys, numpy as np, cv2
SRC = "E:/Music Video Archives/MandelbrotZoom/out/dive_master.mp4"; START, SECS, FPS, RATE, Z, DIM = 470, 118, 30, 10, 1.027, .66
W, H, SW, SH = 1280, 720, 1920, 1080; BASE = 1.19 * W / SW   # 1.19 also pushes the zoom counter (bottom right) out of the picture
n = SECS * FPS; need = SECS * RATE + 2
dec = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-hwaccel", "cuda", "-hwaccel_output_format", "cuda", "-ss", str(START), "-i", SRC, "-frames:v", str(need), "-vf", f"scale_cuda={SW}:{SH}:interp_algo=lanczos:format=nv12,hwdownload,format=nv12,scale=in_color_matrix=bt709:in_range=tv,format=bgr24", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "h264_nvenc", "-preset", "p6", "-tune", "hq", "-profile:v", "high", "-rc", "vbr", "-cq", "27", "-b:v", "0", "-maxrate", "3000k", "-bufsize", "6000k", "-g", "60", "-bf", "2",
    "-spatial-aq", "1", "-temporal-aq", "1", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", sys.argv[1]], stdin=subprocess.PIPE)
read = lambda: np.frombuffer(dec.stdout.read(SW * SH * 3), np.uint8).reshape(SH, SW, 3)
def put(f, z): s = BASE * z; return cv2.warpAffine(f, np.float32([[s, 0, W / 2 - s * SW / 2], [0, s, H / 2 - s * SH / 2]]), (W, H), flags=cv2.INTER_AREA if s < .7 else cv2.INTER_LINEAR)
a, b, at = read(), read(), 0
for i in range(n):
    p = i * RATE / FPS
    while int(p) > at: a, b, at = b, read(), at + 1
    f = p - at; o = cv2.addWeighted(put(a, Z ** f), (1 - f) * DIM, put(b, Z ** (f - 1)), f * DIM, 0)
    e = min(1, i / 45); enc.stdin.write((o if e >= 1 else cv2.convertScaleAbs(o, alpha=e)).tobytes())
enc.stdin.close(); dec.stdout.close(); sys.exit(enc.wait())
