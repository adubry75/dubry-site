#!/bin/bash
# One full-length 1280x720 H.264 video per song for /pistachio/, from the MusicVideos footage. All pixel work on the GPU.
# Run through the queue: gpuq.sh run --label pistachio-web --est 12 --vram 5 -- bash video.sh <tmp_dir> [ids...]
T="$1"; shift; A="/e/Music Video Archives"; M=/c/Users/adubr/source/repos/MusicVideos; OUT="$(cd "$(dirname "$0")/../../pistachio" && pwd)/video"; mkdir -p "$OUT" "$T"
H="-hwaccel cuda -hwaccel_output_format cuda"
E="-an -r 30 -c:v h264_nvenc -preset p6 -tune hq -profile:v high -rc vbr -cq 27 -b:v 0 -maxrate 3000k -bufsize 6000k -g 60 -bf 2 -spatial-aq 1 -temporal-aq 1 -movflags +faststart"
SC="scale_cuda=1280:720:interp_algo=lanczos:format=nv12"
seg(){ ffmpeg -v error -y $H -ss "$3" -t "$4" -i "$2" -vf "$SC" $E "$T/$1.mp4" || echo "FAIL $1"; }
join(){ o=$1; shift; : > "$T/$o.txt"; for s in "$@"; do echo "file '$s.mp4'" >> "$T/$o.txt"; done; ffmpeg -v error -y -f concat -safe 0 -i "$T/$o.txt" -c copy -movflags +faststart "$OUT/$o.mp4" || echo "FAIL join $o"; }
cynphony(){ R=$M/RainbowShorts/out; Q="scale_cuda=404:720:interp_algo=lanczos:format=nv12,hwdownload,format=nv12,fps=30,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709,setsar=1"  # three panels joined in RAM: overlay_cuda refuses mixed sources
	ffmpeg -v error -y $H -stream_loop -1 -i $R/moon_jellies.mp4 $H -stream_loop -1 -i $M/DewdropWorlds/out/dewdrop_worlds_d1.mp4 $H -stream_loop -1 -i $R/suncatcher.mp4 -filter_complex \
	 "[0:v]$Q,pad=424:720:0:0:0x07060d[a];[1:v]$Q,pad=424:720:0:0:0x07060d[b];[2:v]$Q[c];[a][b][c]hstack=3,pad=1280:720:14:0:0x07060d" -t 146 $E "$OUT/cynphony.mp4" || echo FAIL cynphony; }
ternary(){ seg ternary "$A/ToccataTechnicolor/out/draft2_4k.mp4" 285 134; join ternary ternary; }
etude2(){ ffmpeg -v error -y $H -ss 470 -t 118 -i "$A/MandelbrotZoom/out/dive_master.mp4" -vf "scale_cuda=1396:786:interp_algo=lanczos:format=nv12,hwdownload,format=nv12,crop=1280:720:0:0" $E "$OUT/etude2.mp4" || echo FAIL etude2; }  # crop: zoom counter, bottom right
heavy(){ seg heavy "$A/MandelBloom/out/mandelbloom_1080p.mp4" 10 136; join heavy heavy; }
etude1(){ F="$A/MoonlightSonata/out/master/moonlight.mp4"; seg e1a "$F" 20 19.6; seg e1b "$F" 178.5 160; join etude1 e1a e1b; }
mockingbird(){ ffmpeg -v error -y $H -itsscale 1.0947 -i $M/Mockingbird/out/animatic/mockingbird_animatic_v4orch_1080.mp4 -vf "$SC" $E "$OUT/mockingbird.mp4" || echo FAIL mockingbird; }
study3(){ ffmpeg -v error -y $H -ss 40 -t 136 -i "$A/AirOnG/out/air-v2-4k.mp4" -vf "$SC,hwdownload,format=nv12,fps=30,delogo=x=40:y=600:w=370:h=100,delogo=x=1090:y=600:w=180:h=100,delogo=x=1090:y=36:w=180:h=80" $E "$OUT/study3.mp4" || echo FAIL study3; }  # delogo: corner labels
flight(){ F="$A/WinterRun/out/winterrun_4k.mp4"; seg fla "$F" 46 25.5; seg flb "$F" 79 73; seg flc "$F" 158.5 47.5; join flight fla flb flc; }  # skips the poem captions at 40, 73, 153 and the credits
xlynia(){ seg xa $M/AveMariaSchubert/out/d4/ams_S_d4.mp4 237 42; F="$A/ToccataTechnicolor/out/draft2_4k.mp4"; seg xb "$F" 61.6 166.4; seg xc "$F" 274 16; join xlynia xa xb xc; }
study1(){ F="file '$(cygpath -m $M/GlossyLoops/out/glossy_loops_d2_music.mp4)'"; for o in 0 16; do { echo "$F"; echo "inpoint $o"; echo "$F"; echo "$F"; echo "$F"; } > "$T/gl$o.txt"; done  # -stream_loop returns to -ss, not 0: use lists. Mirrored: outer panels match
	Q="scale_cuda=404:720:interp_algo=lanczos:format=nv12,hwdownload,format=nv12,fps=30,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709,setsar=1"; C="$H -f concat -safe 0 -i"
	ffmpeg -v error -y $C "$T/gl0.txt" $C "$T/gl16.txt" $C "$T/gl0.txt" -an -filter_complex \
	 "[0:v]$Q,pad=424:720:0:0:0x07060d[a];[1:v]$Q,pad=424:720:0:0:0x07060d[b];[2:v]$Q[c];[a][b][c]hstack=3,pad=1280:720:14:0:0x07060d" -t 61 $E "$OUT/study1.mp4" || echo FAIL study1; }
mockingbird2(){ python "$(cygpath -m "$(dirname "$0")")/paintings.py" "$(cygpath -m "$OUT")/mockingbird2.mp4" || echo FAIL mockingbird2; }
porter(){ seg porter "$A/AveMariaGounod/out/d4/amg_B_d4.mp4" 232 86; join porter porter; }
for id in "$@"; do $id; echo "$id $(ffprobe -v error -show_entries format=duration,size -of csv=p=0 "$OUT/$id.mp4")"; done
